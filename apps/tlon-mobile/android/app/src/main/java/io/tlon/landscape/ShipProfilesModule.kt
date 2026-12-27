package io.tlon.landscape

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import io.tlon.landscape.notifications.NotificationPresentationState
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

    @ReactMethod
    fun select(target: String, adding: String?, remove: Boolean, dark: Boolean, promise: Promise) {
        val activity = reactApplicationContext.currentActivity as? MainActivity
        if (activity == null || !ShipProfiles.select(activation, target, adding, remove)) {
            promise.reject("E_SELECT", "Could not select this ship. Reopen the list and try again.")
            return
        }
        val login = ShipProfiles.current.login
        val title = when (adding) {
            "self" -> "Connect a ship"
            "hosted" -> "Tlon Hosting"
            else -> login?.cookie?.name?.removePrefix("urbauth-") ?: "Your ships"
        }
        NotificationPresentationState.setActiveChannelId(null)
        activity.runOnUiThread {
            activity.beginShipSwitch(title, dark)
            promise.resolve(null)
            // The host's reload invalidates the old modules, including the
            // op-sqlite handles, before creating the next JS runtime.
            (activity.application as MainApplication).reactHost.reload("switch ship")
        }
    }

    @ReactMethod
    fun finishSwitch() {
        if (activation !== ShipProfiles.current) return
        val activity = reactApplicationContext.currentActivity as? MainActivity ?: return
        activity.runOnUiThread {
            if (activation === ShipProfiles.current) activity.finishShipSwitch()
        }
    }
}
