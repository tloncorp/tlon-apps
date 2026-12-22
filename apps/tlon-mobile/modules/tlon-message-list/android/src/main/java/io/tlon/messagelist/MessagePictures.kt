package io.tlon.messagelist

import android.app.ActivityManager
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Animatable
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.LruCache
import android.util.Size
import com.bumptech.glide.Glide
import com.bumptech.glide.load.DataSource
import com.bumptech.glide.load.engine.DiskCacheStrategy
import com.bumptech.glide.load.engine.GlideException
import com.bumptech.glide.load.model.GlideUrl
import com.bumptech.glide.load.resource.bitmap.DownsampleStrategy
import com.bumptech.glide.request.RequestListener
import com.bumptech.glide.request.target.Target
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** An image to load, decoded to fit this many pixels, or to cover them. */
internal data class ImageRequest(
  val src: String,
  val width: Int,
  val height: Int,
  val cover: Boolean,
  /** Only the first frame of one that moves. */
  val still: Boolean = false
)

/** A decoded image. */
internal class Picture(val bitmap: Bitmap?, private val moving: Drawable?) {
  val bytes: Int = bitmap?.allocationByteCount ?: moving?.let { it.intrinsicWidth * it.intrinsicHeight * 8 } ?: 0

  /**
   * The image as something that plays, for one view to draw: each gets its
   * own, as a drawable redraws one view. Null when it is still.
   */
  fun player(): Drawable? = moving?.let { it.constantState?.newDrawable() ?: it }
}

/** An image to draw now, until its own load finishes if this one is not `settled`. */
internal class FoundPicture(val picture: Picture, val settled: Boolean)

/** What laying out a row needs to know about its images. */
internal interface ImageFacts {
  fun hasFailed(src: String): Boolean

  /** The image's own size in pixels, once it has loaded. */
  fun size(src: String): Size?
}

/**
 * Loads a list's images, off the main thread, and says when each arrives.
 * Decoded images and their sizes are shared by every list, so a chat opened
 * again draws its images at once.
 */
internal class MessagePictures(context: Context) : ImageFacts {
  /** Called on the main thread when an image loads or fails. */
  var onChange: ((src: String) -> Unit)? = null

  private val context = context.applicationContext
  private val main = Handler(Looper.getMainLooper())
  private val loading = mutableSetOf<ImageRequest>()

  // Read while rows are measured off the main thread. When each last failed.
  private val failed = ConcurrentHashMap<String, Long>()

  /** The image to draw until another loads, by the other's source. */
  private val standIns = HashMap<String, String>()

  init {
    shareMemory(this.context)
  }

  override fun hasFailed(src: String) = failed.containsKey(src)

  override fun size(src: String) = sizes[src]

  /**
   * The image, or null while it loads; asking starts the load. One decoded for
   * another size serves meanwhile, or for good when it is large enough, so an
   * image stays drawn as its row learns its size. Failing that, the image it
   * took the place of serves until it loads.
   */
  fun picture(request: ImageRequest): FoundPicture? {
    decoded.get(request)?.let { return FoundPicture(it, settled = true) }
    val other = latest[request.src]?.let { key -> decoded.get(key)?.let { key to it } }
    if (other != null && suits(other.first, other.second, request)) return FoundPicture(other.second, settled = true)
    val hasFailed = failed.containsKey(request.src)
    if (!hasFailed) load(request)
    val meanwhile = other?.second
      ?: standIns[request.src]?.takeUnless { hasFailed }?.let { latest[it] }?.let { decoded.get(it) }
    return meanwhile?.let { FoundPicture(it, settled = false) }
  }

  /**
   * A message's images have changed, as a sent photo's do when its uploaded
   * copy takes the place of the one on the phone.
   */
  fun replace(before: List<ImageRequest>, now: List<ImageRequest>) {
    if (before.size != now.size) return
    for ((old, new) in before zip now) if (old.src != new.src) standIns[new.src] = old.src
  }

  private fun suits(key: ImageRequest, picture: Picture, request: ImageRequest): Boolean {
    if (key.still != request.still) return false
    val bitmap = picture.bitmap ?: return true
    val source = sizes[request.src]
    return (source != null && bitmap.width >= source.width) ||
      scale(bitmap.width, bitmap.height, request.width, request.height, request.cover) <= 1.02f
  }

  /**
   * Tries a failed image again when its row comes into view, as a remounted
   * image would. It keeps its fallback until it loads.
   */
  fun retry(request: ImageRequest) {
    val failedAt = failed[request.src] ?: return
    if (SystemClock.uptimeMillis() - failedAt >= RETRY_INTERVAL_MS) load(request)
  }

  private fun load(request: ImageRequest) {
    if (!loading.add(request)) return
    val finish = { picture: Picture?, size: Size? ->
      main.post {
        loading.remove(request)
        if (picture != null) {
          size?.let { sizes[request.src] = it }
          decoded.put(request, picture)
          latest[request.src] = request
          failed.remove(request.src)
        } else {
          failed[request.src] = SystemClock.uptimeMillis()
        }
        onChange?.invoke(request.src)
      }
    }
    val fit = Fit(request.cover)
    Glide.with(context)
      .asDrawable()
      .load(model(request.src))
      // The file is kept where expo-image keeps its own, so the media viewer
      // has the image a row shows. The decoded image is kept here.
      .diskCacheStrategy(DiskCacheStrategy.DATA)
      .skipMemoryCache(true)
      .downsample(fit)
      .let { if (request.still) it.dontAnimate() else it }
      .addListener(object : RequestListener<Drawable> {
        // A submitted request answers on the thread that decoded the image.
        override fun onResourceReady(
          resource: Drawable,
          model: Any,
          target: Target<Drawable>?,
          dataSource: DataSource,
          isFirstResource: Boolean
        ): Boolean {
          val size = fit.source ?: Size(resource.intrinsicWidth, resource.intrinsicHeight)
          finish(prepare(resource, request), size)
          return false
        }

        override fun onLoadFailed(
          e: GlideException?,
          model: Any?,
          target: Target<Drawable>,
          isFirstResource: Boolean
        ): Boolean {
          finish(null, null)
          return false
        }
      })
      .submit(request.width, request.height)
  }

  private fun prepare(drawable: Drawable, request: ImageRequest): Picture {
    if (drawable is BitmapDrawable) {
      // Sends it to the graphics card now, not in the frame that first draws it.
      drawable.bitmap.prepareToDraw()
      return Picture(drawable.bitmap, null)
    }
    if (drawable is Animatable) return Picture(null, drawable)
    // An SVG, drawn once at the size it is shown.
    val scale = scale(drawable.intrinsicWidth, drawable.intrinsicHeight, request.width, request.height, request.cover)
    val bitmap = Bitmap.createBitmap(
      max(1, (drawable.intrinsicWidth * scale).roundToInt()),
      max(1, (drawable.intrinsicHeight * scale).roundToInt()),
      Bitmap.Config.ARGB_8888
    )
    drawable.setBounds(0, 0, bitmap.width, bitmap.height)
    drawable.draw(Canvas(bitmap))
    return Picture(bitmap, null)
  }

  private fun model(src: String): Any = when {
    src.startsWith("http://") || src.startsWith("https://") -> GlideUrl(src)
    // A bundled image, by its resource name in a release build.
    !src.contains(':') -> context.resources.getIdentifier(src, "drawable", context.packageName)
    src.startsWith("res:/") -> Uri.parse(src.replaceFirst("res:/", "android.resource://${context.packageName}/"))
    else -> src
  }

  /** Decodes an image no larger than it is drawn, and notes its own size. */
  private class Fit(private val cover: Boolean) : DownsampleStrategy() {
    @Volatile
    var source: Size? = null
      private set

    override fun getScaleFactor(sourceWidth: Int, sourceHeight: Int, requestedWidth: Int, requestedHeight: Int): Float {
      if (source == null) source = Size(sourceWidth, sourceHeight)
      val scale = min(1f, scale(sourceWidth, sourceHeight, requestedWidth, requestedHeight, cover))
      // A canvas refuses a bitmap over 100 MB.
      return min(scale, sqrt(MAX_PIXELS / (sourceWidth.toFloat() * sourceHeight)))
    }

    override fun getSampleSizeRounding(
      sourceWidth: Int,
      sourceHeight: Int,
      requestedWidth: Int,
      requestedHeight: Int
    ) = SampleSizeRounding.QUALITY
  }

  companion object {
    private const val RETRY_INTERVAL_MS = 15_000L
    private const val MAX_PIXELS = 25_000_000f

    // Main thread only.
    private lateinit var decoded: LruCache<ImageRequest, Picture>
    private val latest = HashMap<String, ImageRequest>()
    private val sizes = ConcurrentHashMap<String, Size>()

    private fun scale(width: Int, height: Int, toWidth: Int, toHeight: Int, cover: Boolean): Float {
      val across = toWidth.toFloat() / width
      val down = toHeight.toFloat() / height
      return if (cover) max(across, down) else min(across, down)
    }

    /** Half the memory an app is given, up to 200 MB, and none under pressure. */
    private fun shareMemory(context: Context) {
      if (::decoded.isInitialized) return
      val megabytes = min(200, context.getSystemService(ActivityManager::class.java).memoryClass / 2)
      decoded = object : LruCache<ImageRequest, Picture>(megabytes * 1024 * 1024) {
        override fun sizeOf(key: ImageRequest, value: Picture) = max(1, value.bytes)
      }
      context.registerComponentCallbacks(object : ComponentCallbacks2 {
        override fun onTrimMemory(level: Int) {
          if (level >= ComponentCallbacks2.TRIM_MEMORY_BACKGROUND) decoded.evictAll()
        }

        override fun onConfigurationChanged(newConfig: Configuration) = Unit

        @Deprecated("Deprecated in Java")
        override fun onLowMemory() = decoded.evictAll()
      })
    }
  }
}
