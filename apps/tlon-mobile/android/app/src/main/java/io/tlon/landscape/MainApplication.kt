package io.tlon.landscape

import android.app.Application
import android.content.res.Configuration
import android.util.Log
import androidx.annotation.NonNull
import androidx.lifecycle.ProcessLifecycleOwner
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.common.ReleaseLevel
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint
import com.facebook.soloader.SoLoaderDSONotFoundError
import expo.modules.ApplicationLifecycleDispatcher
import expo.modules.ExpoReactHostFactory
import io.tlon.landscape.images.GlideGifDecoders
import io.tlon.landscape.notifications.TalkNotificationManager
import io.tlon.landscape.storage.SecureStorage
import io.branch.rnbranch.RNBranchModule
import java.io.IOException
import java.security.GeneralSecurityException

class MainApplication : Application(), ReactApplication {

  companion object {
    /** Set when the native libraries are missing, so [IncompleteInstallActivity] replaces the app. */
    var isInstallIncomplete = false
      private set
  }

  override val reactHost: ReactHost by lazy {
    ExpoReactHostFactory.getDefaultReactHost(
      context = applicationContext,
      packageList = PackageList(this).packages.apply {
        add(TalkPackage())
      },
      jsMainModulePath = ".expo/.virtual-metro-entry"
    )
  }

  override fun onCreate() {
    super.onCreate()
    // Crashlytics installed its handler from a content provider, before this.
    ThreadExhaustionDiagnostics.install()
    DefaultNewArchitectureEntryPoint.releaseLevel = ReleaseLevel.STABLE
    try {
      loadReactNative(this)
    } catch (e: SoLoaderDSONotFoundError) {
      Log.e("MainApplication", "Native libraries are missing", e)
      isInstallIncomplete = true
      return
    }

    ApplicationLifecycleDispatcher.onApplicationCreate(this)
    ProcessLifecycleOwner.get().lifecycle.addObserver(AppLifecycleManager(this))

    try {
      SecureStorage.create(this)
    } catch (e: GeneralSecurityException) {
      throw RuntimeException(e)
    } catch (e: IOException) {
      throw RuntimeException(e)
    }

    TalkNotificationManager.createNotificationChannel(this)

    // Must run before the first image load, so that Glide hasn't cached a load
    // path that skips these decoders.
    GlideGifDecoders.install(this)

    // Branch logging for debugging
    if (BuildConfig.DEBUG) {
      RNBranchModule.enableLogging()
    }

    RNBranchModule.getAutoInstance(this)
  }

  override fun onConfigurationChanged(@NonNull newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    ApplicationLifecycleDispatcher.onConfigurationChanged(this, newConfig)
  }
}
