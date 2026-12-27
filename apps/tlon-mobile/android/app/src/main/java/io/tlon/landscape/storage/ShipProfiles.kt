package io.tlon.landscape.storage

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

/**
 * One encrypted, device-local directory. A profile ID is an opaque storage key,
 * never a hostname or an @p. Unfinished onboarding has a key of its own but
 * doesn't become a saved login until it authenticates with the ship.
 */
internal object ShipProfiles {
    const val ORIGINAL = "legacy"
    private const val ACTIVE = "activeProfile"
    private const val DIRECTORY = "shipDirectory"
    private const val ADDING = "addingShip"
    private const val RETURN_TO = "beforeAddingShip"
    private const val RETIRED = "retiredProfile"
    private const val RETIRED_DATABASES = "retiredProfileDatabases"
    private const val OWNER = "notificationOwner"
    private const val BOUND = "registeredPushOwner"
    private const val SEPARATE_ALERTS = "hasHadMultipleShips"
    private val prefs get() = SecureStorage.sharedPreferences
    private fun sessionKey(id: String) = "login.$id"
    private fun checked(id: String) = "checked.$id"
    private fun count(id: String) = "count.$id"
    private fun pending(id: String) = "pending.$id"

    // Compare by reference. Even returning to the same ship creates a new lease.
    class Activation(val id: String, val switched: Boolean = false) {
        @Volatile var login: ShipLogin? = null
    }
    @Volatile lateinit var current: Activation
        private set

    private fun load(id: String, switched: Boolean = false) = Activation(id, switched).also {
        it.login = session(id)?.let { raw -> login(JSONObject(raw)) }
    }

    fun initialize() {
        current = load(prefs.getString(ACTIVE, null) ?: ORIGINAL)
        if (directory().size > 1) {
            prefs.edit().putBoolean(SEPARATE_ALERTS, true)
                .putString(OWNER, pushOwner(directory())).apply()
        }
        if (separateAlerts()) SecureStorage.clear()
    }

    private fun login(info: JSONObject): ShipLogin? {
        if (info.isNull("authCookie")) return null
        return ShipLogin.parse(info.getString("ship"), info.getString("shipUrl"), info.getString("authCookie"))
    }

    fun session(id: String): String? = prefs.getString(sessionKey(id), null)

    // The failed request can retry immediately, before the JS storage read
    // completes. Update the active cookie jar and its durable copy together.
    @Synchronized
    fun refreshCookie(activation: Activation, ship: String, url: String, cookie: String): Boolean {
        if (activation !== current) return false
        val stored = session(activation.id)?.let { JSONObject(it) } ?: return false
        if (stored.optString("ship") != ship || stored.optString("shipUrl") != url) return false
        return save(activation, stored.put("authCookie", cookie).toString())
    }

    private fun directory(): List<JSONObject> {
        val json = JSONArray(prefs.getString(DIRECTORY, "[]")!!)
        return List(json.length()) { json.getJSONObject(it) }
    }

    val owner: String? get() = prefs.getString(OWNER, null)
    val profileCount: Int get() = directory().size
    private val bound: String? get() = prefs.getString(BOUND, null)

    // Hosting can pause an inactive node. Give it the single push binding
    // instead of polling it. For all-self setups the first ship keeps push.
    private fun pushOwner(entries: List<JSONObject>): String? =
        (entries.find { it.getString("authType") == "hosted" } ?: entries.firstOrNull())?.getString("id")

    // An old provider may deliver delayed messages after logout. Never go
    // back to trusting unaddressed rich payloads after a change of identity.
    @JvmStatic
    fun separateAlerts(): Boolean = prefs.getBoolean(SEPARATE_ALERTS, false) || prefs.contains(ADDING)

    @Synchronized
    fun registered(activation: Activation) {
        if (activation === current && activation.id == owner) {
            prefs.edit().putString(BOUND, activation.id).apply()
        }
    }

    class AlertTarget(val id: String, val login: ShipLogin, val activation: Activation)

    @Synchronized
    fun alertTargets(background: Boolean): List<AlertTarget> {
        val entries = directory()
        if (entries.size < 2) return emptyList()
        return entries.mapNotNull { entry ->
            val id = entry.getString("id")
            if (entry.getString("authType") != "self" || (!background && current.id == id) ||
                (owner == id && bound == id)) return@mapNotNull null
            val credentials = session(id)?.let { login(JSONObject(it)) } ?: return@mapNotNull null
            AlertTarget(id, credentials, current)
        }
    }

    @Synchronized
    fun updateActivity(target: AlertTarget, newest: Long, total: Int, background: Boolean,
                       deliver: (Boolean) -> Unit) {
        val id = target.id
        if (current !== target.activation || (!background && current.id == id) ||
            (owner == id && bound == id) || session(id) == null) return
        val before = prefs.getLong(checked(id), System.currentTimeMillis())
        val oldCount = prefs.getInt(count(id), -1)
        val alert = total > 0 && newest > before && total > oldCount
        val editor = prefs.edit().putLong(checked(id), maxOf(before, newest)).putInt(count(id), total)
        if (alert || total == 0) {
            editor.putBoolean(pending(id), alert)
            deliver(alert)
        }
        editor.apply()
    }

    @Synchronized
    fun snapshot(): String = JSONObject()
        .put("active", current.id)
        .put("switched", current.switched)
        .put("profiles", JSONArray(directory().map {
            it.put("hasActivity", prefs.getBoolean(pending(it.getString("id")), false))
        }))
        .put("separateAlerts", separateAlerts())
        .put("pushRegistered", owner != null && owner == bound)
        .put("adding", prefs.getString(ADDING, null))
        .put("returnTo", prefs.getString(RETURN_TO, null))
        .put("owner", owner)
        .toString()

    @Synchronized
    fun save(activation: Activation, raw: String): Boolean {
        if (activation !== current) return false
        val id = activation.id
        val editor = prefs.edit()
        if (raw == "null") {
            // Paused Hosting nodes return to onboarding without logging out.
            // Keep their slot reserved until explicit sign-out.
            activation.login = null
            editor.remove(sessionKey(id)).apply()
            return true
        }
        val info = JSONObject(raw)
        val ship = info.getString("ship").removePrefix("~")
        val authType = info.getString("authType")
        val credentials = login(info)
        if (ship.isBlank() || authType !in listOf("self", "hosted")) return false
        if (!info.isNull("authCookie") && credentials == null) return false
        val entries = directory()
        val existing = entries.find { it.getString("id") == id }
        if (existing != null) {
            if (existing.getString("ship") != ship || existing.getString("authType") != authType) return false
        } else {
            val adding = prefs.getString(ADDING, null)
            if (adding != null && adding != authType) return false
            if (entries.any { it.getString("ship") == ship }) return false
            if (authType == "hosted" && entries.any { it.getString("authType") == "hosted" }) return false
            val item = JSONObject().put("id", id).put("ship", ship).put("authType", authType)
            editor.putString(DIRECTORY, JSONArray(entries + item).toString()).remove(ADDING).remove(RETURN_TO)
            if (entries.isNotEmpty()) editor.putBoolean(SEPARATE_ALERTS, true)
            val nextOwner = pushOwner(entries + item)
            if (owner != nextOwner) editor.putString(OWNER, nextOwner).remove(BOUND)
            editor.putLong(checked(id), System.currentTimeMillis())
        }
        activation.login = credentials
        editor.putString(sessionKey(id), raw).apply()
        return true
    }

    // Commit before reloading the React host. If Android kills the process
    // mid-transition the selected database and the selected session still agree.
    @Synchronized
    fun select(activation: Activation, target: String, adding: String?, remove: Boolean): Boolean {
        if (activation !== current) return false
        val id = activation.id
        val entries = directory()
        val remaining = if (remove) entries.filterNot { it.getString("id") == id } else entries
        val editor = prefs.edit().remove(ADDING).remove(RETURN_TO)
        val nextId = when {
            adding != null -> {
                if (remove || entries.none { it.getString("id") == id }) return false
                if (adding != "self" && adding != "hosted") return false
                if (adding == "hosted" && entries.any { it.getString("authType") == "hosted" }) return false
                editor.putString(ADDING, adding).putString(RETURN_TO, id)
                UUID.randomUUID().toString()
            }
            remove && remaining.isEmpty() -> UUID.randomUUID().toString()
            else -> {
                if (target == id || remaining.none { it.getString("id") == target }) return false
                if (!remove && prefs.contains(ADDING)) return false
                target
            }
        }
        if (remove) {
            editor.remove(sessionKey(id)).putStringSet(RETIRED_DATABASES, retiredIds() + id).remove(RETIRED)
            editor.putString(DIRECTORY, JSONArray(remaining).toString())
            editor.remove(checked(id)).remove(count(id)).remove(pending(id))
            if (owner == id) editor.putString(OWNER, pushOwner(remaining)).remove(BOUND)
            if (entries.any { it.getString("id") == id }) editor.putBoolean(SEPARATE_ALERTS, true)
        } else {
            editor.putLong(checked(id), System.currentTimeMillis()).remove(count(id))
        }
        editor.remove(pending(nextId))
        if (!editor.putString(ACTIVE, nextId).commit()) return false
        SecureStorage.clear()
        activation.login = null
        current = load(nextId, switched = true)
        return true
    }

    // Pick up any cleanup queued by the single-entry preview, too.
    private fun retiredIds(): Set<String> =
        prefs.getStringSet(RETIRED_DATABASES, emptySet()).orEmpty() +
            listOfNotNull(prefs.getString(RETIRED, null))

    // Called by the incoming runtime, after op-sqlite has invalidated the old
    // bridge and released its handles. A crash leaves the cleanup queued.
    @Synchronized
    fun cleanRetiredDatabase(context: android.content.Context) {
        val queued = retiredIds()
        if (queued.isEmpty()) return
        val saved = directory().map { it.getString("id") }
        // nativeDb.ts opens op-sqlite with location: 'default'. Android's
        // deleteDatabase(name) only looks in the parent of that directory.
        val remaining = queued.filterTo(mutableSetOf()) { id ->
            id == current.id || id in saved || !removeDatabaseFiles(context::getDatabasePath, id)
        }
        prefs.edit().remove(RETIRED).putStringSet(RETIRED_DATABASES, remaining).apply()
    }

    internal fun removeDatabaseFiles(databasePath: (String) -> File, id: String): Boolean {
        if (id != ORIGINAL && runCatching { UUID.fromString(id).toString() }.getOrNull() != id) return false
        val location = databasePath("default")
        val name = if (id == ORIGINAL) "tlon.sqlite" else "tlon-$id.sqlite"
        return listOf("", "-journal", "-wal", "-shm").all { suffix ->
            val file = File(location, name + suffix)
            !file.exists() || (file.isFile && file.delete())
        }
    }
}
