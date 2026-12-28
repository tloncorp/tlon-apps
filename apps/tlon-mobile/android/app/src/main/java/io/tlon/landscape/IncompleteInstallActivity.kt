package io.tlon.landscape

import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import androidx.core.app.AppComponentFactory

/**
 * Shown in place of the app when its native libraries are missing: Google Play
 * delivers them in a separate APK, and a copy installed from the base APK alone
 * doesn't have them (TLON-7138). React Native can't start in that copy.
 */
class IncompleteInstallActivity : Activity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    setTheme(android.R.style.Theme_DeviceDefault_Light_NoActionBar)
    super.onCreate(savedInstanceState)
    AlertDialog.Builder(this)
      .setTitle(R.string.incomplete_install_title)
      .setMessage(R.string.incomplete_install_message)
      .setPositiveButton(R.string.incomplete_install_open_store) { _, _ -> openStore() }
      .setOnDismissListener { finish() }
      .show()
  }

  private fun openStore() {
    try {
      startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$packageName"))
      )
    } catch (e: ActivityNotFoundException) {
      // A sideloaded or managed device may have neither Google Play nor a browser.
      Toast.makeText(this, R.string.incomplete_install_store_unavailable, Toast.LENGTH_LONG).show()
    }
  }

  /**
   * Creates this activity wherever Android asks for one of the app's. Launching it from
   * `MainApplication` instead isn't reliable: Android can treat that as a background launch and
   * block it, which leaves a blank screen.
   */
  class ComponentFactory : AppComponentFactory() {
    override fun instantiateActivityCompat(cl: ClassLoader, className: String, intent: Intent?): Activity =
      if (MainApplication.isInstallIncomplete) {
        IncompleteInstallActivity()
      } else {
        super.instantiateActivityCompat(cl, className, intent)
      }
  }
}
