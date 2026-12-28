package io.tlon.landscape

import android.app.Activity
import android.app.AlertDialog
import android.app.Application
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Log
import kotlin.system.exitProcess

/**
 * Shown in place of the app when its native libraries are missing: Google Play
 * delivers them in a separate APK, and a copy installed from the base APK alone
 * doesn't have them (TLON-7138). React Native can't start in that copy, so this
 * runs in a process of its own that never loads it.
 */
class IncompleteInstallActivity : Activity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    AlertDialog.Builder(this)
      .setTitle(R.string.incomplete_install_title)
      .setMessage(R.string.incomplete_install_message)
      .setPositiveButton(R.string.incomplete_install_open_store) { _, _ ->
        startActivity(
          Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$packageName"))
        )
      }
      .setOnDismissListener { finish() }
      .show()
  }

  companion object {
    private const val PROCESS_SUFFIX = ":incomplete_install"

    fun isCurrentProcess(): Boolean = Application.getProcessName().endsWith(PROCESS_SUFFIX)

    /** Replaces the app with this screen. Started in the background, the app just exits. */
    fun replaceApp(app: Application, error: Throwable): Nothing {
      Log.e("IncompleteInstall", "Native libraries are missing", error)
      app.startActivity(
        Intent(app, IncompleteInstallActivity::class.java)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
      )
      exitProcess(0)
    }
  }
}
