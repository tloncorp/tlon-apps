package io.tlon.landscape;

import android.content.SharedPreferences;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import java.util.Random;
import io.tlon.landscape.notifications.NotificationPresentationState;
import io.tlon.landscape.storage.SecureStorage;
import io.tlon.landscape.storage.ShipProfiles;

public class UrbitModule extends ReactContextBaseJavaModule {
    private final ShipProfiles.Activation activation = ShipProfiles.INSTANCE.getCurrent();

    private boolean useSingleShipStorage() {
        return activation == ShipProfiles.INSTANCE.getCurrent() && !ShipProfiles.separateAlerts();
    }

    UrbitModule(ReactApplicationContext context) {
        super(context);
        ReactHealthMonitor.setReactContext(context);
    }

    @NonNull
    @Override
    public String getName() {
        return "UrbitModule";
    }

    @ReactMethod
    public void setUrbit(String shipName, String shipUrl, String authCookie) {
        if (!useSingleShipStorage()) return;
        SharedPreferences.Editor editor = SecureStorage.sharedPreferences.edit();
        editor.putString(SecureStorage.SHIP_NAME_KEY, shipName);
        editor.putString(SecureStorage.SHIP_URL_KEY, shipUrl);
        editor.putString(SecureStorage.AUTH_COOKIE_KEY, authCookie.split(";")[0]);
        String uid = Long.toString(System.currentTimeMillis() / 1000L) + "-" + String.format("%06x", new Random().nextInt(0x1000000));
        editor.putString(SecureStorage.CHANNEL_URL, shipUrl + "/~/channel/" + uid);
        // reset the cached backend capabilities for the new login; JS
        // re-resolves them from the ship's version. avoids using a prior
        // ship's v9/v10 marks.
        editor.remove(SecureStorage.ACTIVITY_SUPPORTS_REACTIONS_KEY);
        editor.remove(SecureStorage.ACTIVITY_SUPPORTS_NOTES_KEY);
        editor.apply();
    }

    // A mid-session reauth mints a new cookie; the notification service reads
    // its own copy out of SharedPreferences, so without this it keeps using the
    // one from login and every push fetch comes back 401/403. Writes only the
    // cookie -- setUrbit would also rotate CHANNEL_URL and drop the cached
    // activity capabilities, which a reauth has no business doing.
    //
    // The ship and url are verified here rather than by the caller because
    // only here can the check and the write happen together. JS reaches this
    // point through awaits, and an account switch calls setUrbit synchronously,
    // so any decision the caller made can already be stale on arrival. A
    // cookie for a ship this device is no longer pointed at is dropped: pairing
    // it with the stored url is what breaks every push fetch.
    @ReactMethod
    public void setAuthCookie(String shipName, String shipUrl, String authCookie) {
        if (!useSingleShipStorage()) return;
        String currentShipName = SecureStorage.getString(SecureStorage.SHIP_NAME_KEY);
        String currentShipUrl = SecureStorage.getString(SecureStorage.SHIP_URL_KEY);
        if (!shipName.equals(currentShipName) || !shipUrl.equals(currentShipUrl)) {
            return;
        }
        SharedPreferences.Editor editor = SecureStorage.sharedPreferences.edit();
        editor.putString(SecureStorage.AUTH_COOKIE_KEY, authCookie.split(";")[0]);
        editor.apply();
    }

    @ReactMethod
    public void clearUrbit() {
        if (activation != ShipProfiles.INSTANCE.getCurrent()) return;
        NotificationPresentationState.setActiveChannelId(null);
        SecureStorage.clear();
    }

    @ReactMethod
    public void setActiveNotificationChannel(@Nullable String channelId) {
        if (!useSingleShipStorage()) return;
        NotificationPresentationState.setActiveChannelId(channelId);
    }

    // Caches whether the connected backend's %activity supports reactions, so
    // the notification service can choose the v9 (activity-event-1) vs v8
    // (activity-event) fetch without scrying for a version itself.
    @ReactMethod
    public void setActivitySupportsReactions(boolean supported) {
        if (!useSingleShipStorage()) return;
        SharedPreferences.Editor editor = SecureStorage.sharedPreferences.edit();
        editor.putBoolean(SecureStorage.ACTIVITY_SUPPORTS_REACTIONS_KEY, supported);
        editor.apply();
    }

    // Same pattern for notes activity: gates the v10 (activity-event-2) fetch.
    @ReactMethod
    public void setActivitySupportsNotes(boolean supported) {
        if (!useSingleShipStorage()) return;
        SharedPreferences.Editor editor = SecureStorage.sharedPreferences.edit();
        editor.putBoolean(SecureStorage.ACTIVITY_SUPPORTS_NOTES_KEY, supported);
        editor.apply();
    }

    @ReactMethod
    public void updateBadgeCount(int count, String uid) {}

    @ReactMethod
    public void signalJsReady() {
        ReactHealthMonitor.signalJsReady();
    }
}
