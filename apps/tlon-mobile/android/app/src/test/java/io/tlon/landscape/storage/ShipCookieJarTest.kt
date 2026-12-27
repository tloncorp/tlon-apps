package io.tlon.landscape.storage

import okhttp3.HttpUrl.Companion.toHttpUrl
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ShipCookieJarTest {
    private val base = "http://localhost:38851"
    private val first = "urbauth-~zod=first"
    private val activation = ShipProfiles.Activation("legacy").apply {
        login = ShipLogin.parse("zod", base, "$first; Path=/; HttpOnly")
    }
    private val jar = ShipCookieJar(activation)

    @Test
    fun matchesExactOriginIncludingPortAndScheme() {
        assertEquals("first", jar.loadForRequest("$base/~/channel/123".toHttpUrl()).single().value)
        listOf("http://localhost:38852", "https://localhost:38851",
            "http://example.org:38851", "$base/~/login").forEach {
            assertTrue(jar.loadForRequest(it.toHttpUrl()).isEmpty())
        }
    }

    @Test
    fun rejectsAnUnrelatedIdentityAndIgnoresLateCookies() {
        assertNull(ShipLogin.parse("nec", base, first))
        val other = ShipLogin.parse("~nec", base, "urbauth-~nec=other")!!
        jar.saveFromResponse(base.toHttpUrl(), listOf(other.cookie))
        assertEquals("first", jar.loadForRequest(base.toHttpUrl()).single().value)
        activation.login = null
        assertTrue(jar.loadForRequest(base.toHttpUrl()).isEmpty())
    }
}
