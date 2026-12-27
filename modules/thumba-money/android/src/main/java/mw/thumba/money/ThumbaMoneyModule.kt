package mw.thumba.money

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference
import kotlin.concurrent.thread

/** The bridge between the screens and the money kept on this phone. */
class ThumbaMoneyModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val store get() = Store.get(context)

  private fun granted(p: String) = context.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

  private fun open(intent: Intent) {
    val activity = appContext.currentActivity
    if (activity != null) activity.startActivity(intent) else context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  private fun online(promise: Promise, work: () -> Int) {
    thread {
      try { promise.resolve(mapOf("added" to work(), "problem" to "")) }
      catch (e: MailRefused) { promise.resolve(mapOf("added" to 0, "problem" to "password")) }
      catch (e: java.io.IOException) { promise.resolve(mapOf("added" to 0, "problem" to "network")) }
      catch (e: Exception) { promise.resolve(mapOf("added" to 0, "problem" to "other")) }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("ThumbaMoney")
    Events("onChange")

    OnCreate { live = WeakReference(this@ThumbaMoneyModule) }

    AsyncFunction("load") {
      mapOf(
        "accounts" to store.rows("accounts"),
        "balances" to store.rows("balances", order = "at"),
        "tx" to store.rows("tx", "removed = 0", "at DESC, id DESC"),
        "plans" to store.rows("plans", order = "id"),
        "steps" to store.rows("steps", order = "id"),
        "limits" to store.rows("limits"),
        "bills" to store.rows("bills", order = "day"),
        "loans" to store.rows("loans", "amount > 0", "lender"),
        "setup" to store.prefs.getBoolean("setup", false),
        "payday" to store.prefs.getInt("payday", 0),
        "readAt" to store.prefs.getLong("readAt", 0).toDouble(),
        "mail" to mapOf(
          "address" to store.prefs.getString("mailUser", "").orEmpty(),
          "at" to store.prefs.getLong("mailAt", 0).toDouble(),
          "problem" to store.prefs.getString("mailProblem", "").orEmpty(),
        ),
        "access" to mapOf(
          "sms" to (granted(Manifest.permission.READ_SMS) && granted(Manifest.permission.RECEIVE_SMS)),
          "notifications" to context.getSystemService(NotificationManager::class.java).areNotificationsEnabled(),
          "alerts" to (Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners").orEmpty().contains(context.packageName + "/")),
        ),
      )
    }

    AsyncFunction("readInbox") {
      if (!granted(Manifest.permission.READ_SMS)) mapOf("added" to 0, "unknown" to emptyList<Any>()) else Collect.inbox(context)
    }

    // These wait for the network, so they get their own thread and never hold up the screens.
    AsyncFunction("connectMail") { address: String, password: String, promise: Promise -> online(promise) { Mailbox.connect(context, address, password) } }
    AsyncFunction("readMail") { promise: Promise -> online(promise) { Mailbox.read(context) } }
    AsyncFunction("disconnectMail") { Mailbox.disconnect(store) }

    AsyncFunction("save") { table: String, row: Map<String, Any?> ->
      val id = store.save(table, row)
      if (table == "tx") Notices.clear(context, id)
      id.toDouble()
    }

    AsyncFunction("remove") { table: String, id: String -> store.remove(table, id) }

    /** Understands pasted text. Nothing is saved until the person confirms. */
    Function("understand") { text: String ->
      Reader.read(text)?.let { r ->
        mapOf(
          "amount" to r.amount.toDouble(), "incoming" to (if (r.incoming) 1 else 0), "type" to r.type, "party" to r.party,
          "fee" to r.fee.toDouble(), "balance" to r.balance?.toDouble(), "ref" to r.ref, "account" to (Providers.forText(text)?.id ?: ""),
          "at" to Reader.dayIn(text, System.currentTimeMillis())?.toDouble(),
        )
      }
    }

    AsyncFunction("addRead") { text: String, account: String, at: Double ->
      val r = Reader.read(text) ?: return@AsyncFunction 0.0
      Providers.byId(account)?.let(store::accountFor)
      val id = store.add(account, at.toLong(), r, "email", text)
      store.pairTransfers()
      id?.toDouble() ?: 0.0
    }

    Function("linkSender") { sender: String, account: String -> store.save("senders", mapOf("sender" to Providers.key(sender), "account" to account)); Unit }

    Function("providers") { Providers.all.map { mapOf("id" to it.id, "name" to it.name, "kind" to it.kind) } }

    Function("setSetting") { key: String, value: Int ->
      when (key) {
        "setup" -> store.prefs.edit().putBoolean("setup", value == 1).apply()
        "payday" -> store.prefs.edit().putInt("payday", value).apply()
      }
    }

    Function("openSettings") { kind: String ->
      if (kind == "alerts") open(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
      else open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
    }

    AsyncFunction("deleteEverything") { store.wipe() }
  }

  companion object {
    private var live: WeakReference<ThumbaMoneyModule>? = null

    /** Tells an open screen that a message arrived, so it can show the new numbers. */
    fun changed() { runCatching { live?.get()?.sendEvent("onChange", emptyMap<String, Any?>()) } }
  }
}
