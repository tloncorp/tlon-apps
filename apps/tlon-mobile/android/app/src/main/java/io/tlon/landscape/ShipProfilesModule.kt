package io.tlon.landscape

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import io.tlon.landscape.storage.SecureStorage

class ShipProfilesModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    // Immutable for the life of this bridge. Do not re-read the active selector
    // from an async completion, which may belong to an outgoing runtime.
    private val profileId = SecureStorage.getString("activeProfile") ?: "legacy"

    override fun getName() = "ShipProfiles"

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun getProfileId(): String = profileId
}
