package io.tlon.landscape

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import io.tlon.landscape.storage.ShipProfiles

class ShipProfilesModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    // Immutable for the life of this bridge. Do not re-read the active selector
    // from an async completion, which may belong to an outgoing runtime.
    private val activation = ShipProfiles.current

    init {
        ShipProfiles.cleanRetiredDatabase(context)
    }

    override fun getName() = "ShipProfiles"

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun getProfileId(): String = activation.id

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun getSnapshot(): String = ShipProfiles.snapshot()

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun getSession(): String = ShipProfiles.session(activation.id) ?: ""

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun setSession(value: String): Boolean = ShipProfiles.save(activation, value)
}
