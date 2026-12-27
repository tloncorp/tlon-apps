package io.tlon.landscape.storage

import com.facebook.react.modules.network.CookieJarContainer
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

internal class ShipLogin private constructor(val origin: HttpUrl, val cookie: Cookie) {
    companion object {
        fun parse(ship: String, url: String, raw: String): ShipLogin? {
            val origin = url.toHttpUrlOrNull() ?: return null
            val cookie = Cookie.parse(origin, raw.substringBefore(";") + "; Path=/") ?: return null
            if (cookie.name != "urbauth-~${ship.removePrefix("~")}" || cookie.value.isEmpty()) return null
            return ShipLogin(origin, cookie)
        }
    }

    fun matches(url: HttpUrl) =
        url.scheme == origin.scheme && url.host == origin.host && url.port == origin.port
}

/**
 * Both Expo fetch (including the event stream) and RN networking create their
 * clients through OkHttpClientProvider. Android's WebView jar spans React
 * reloads and ignores ports. Bind the pair to this runtime instead. Hosting
 * supplies its separate SolarisSession explicitly from secure storage.
 */
internal class ShipCookieJar(private val activation: ShipProfiles.Activation) : CookieJarContainer {
    override fun setCookieJar(cookieJar: CookieJar) = Unit
    override fun removeCookieJar() = Unit

    // Only login/reauth can replace the credential, after checking the ship
    // and persisting it. Never accept an anonymous cookie from a 401 or a
    // redirect, nor let an old response repopulate the next runtime's jar.
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) = Unit

    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val login = activation.login ?: return emptyList()
        if (!login.matches(url) || url.encodedPath == "/~/login") return emptyList()
        return listOf(login.cookie)
    }
}
