package mw.thumba.money

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Telephony
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.widget.Toast
import java.util.Calendar
import kotlin.concurrent.thread

object Collect {
  /** Reads the SMS inbox. Only messages from banks and wallets are kept; the rest are skipped and never stored. */
  @Synchronized
  fun inbox(context: Context): Map<String, Any> {
    val store = Store.get(context)
    store.reread()
    var added = 0
    val unknown = HashMap<String, Pair<Int, String>>()
    context.contentResolver.query(
      Telephony.Sms.Inbox.CONTENT_URI, arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE), null, null, "${Telephony.Sms.DATE} ASC",
    )?.use { c ->
      val db = store.writableDatabase
      db.beginTransaction()
      try {
        while (c.moveToNext()) {
          val sender = c.getString(0) ?: continue
          val body = c.getString(1) ?: continue
          if (Providers.isPhoneNumber(sender)) continue
          Reader.owed(sender, body)?.let { store.owe(it, c.getLong(2)) }
          val r = Reader.read(body) ?: continue
          val account = store.accountFor(sender)
          if (account != null) { if (store.add(account, c.getLong(2), r, "sms", body) != null) added++ }
          else if (store.rows("senders", "sender = '${Providers.key(sender)}'").isEmpty()) unknown[sender] = ((unknown[sender]?.first ?: 0) + 1) to body
        }
        store.pairTransfers()
        db.setTransactionSuccessful()
      } finally { db.endTransaction() }
    }
    store.prefs.edit().putLong("readAt", System.currentTimeMillis()).apply()
    return mapOf("added" to added, "unknown" to unknown.map { (s, v) -> mapOf("sender" to s, "count" to v.first, "example" to v.second) }.sortedByDescending { it["count"] as Int })
  }

  fun arrived(context: Context, account: String, at: Long, r: Reading, source: String, raw: String): Boolean {
    val store = Store.get(context)
    val id = store.add(account, at, r, source, raw) ?: return false
    store.pairTransfers()
    ThumbaMoneyModule.changed()
    if (!store.prefs.getBoolean("setup", false)) return true
    val label = store.tx(id)?.get("label") as? String
    if (label.isNullOrEmpty()) Notices.ask(context, id)
    if (!r.incoming && label != "transfer") overspending(context, store)
    return true
  }

  /** One warning a day at most, when today is already twice a normal day. */
  private fun overspending(context: Context, store: Store) {
    val c = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }
    val today = c.timeInMillis
    if (store.prefs.getLong("warned", 0) == today) return
    val days = Math.min(30, ((today - store.firstTxAt()) / 86_400_000L).toInt())
    if (days < 7) return
    val normal = store.spentBetween(today - days * 86_400_000L, today) / days
    val spent = store.spentBetween(today, System.currentTimeMillis() + 60_000)
    if (normal <= 0 || spent < normal * 2) return
    store.prefs.edit().putLong("warned", today).apply()
    Notices.overspending(context, spent, normal)
  }
}

class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
    val sender = parts.firstOrNull()?.displayOriginatingAddress ?: return
    val body = parts.joinToString("") { it.displayMessageBody.orEmpty() }
    val done = goAsync()
    thread {
      try {
        if (!Providers.isPhoneNumber(sender)) Reader.owed(sender, body)?.let { Store.get(context).owe(it, System.currentTimeMillis()); ThumbaMoneyModule.changed() }
        val r = Reader.read(body)
        val account = if (r == null) null else Store.get(context).accountFor(sender)
        if (r != null && account != null) Collect.arrived(context, account, System.currentTimeMillis(), r, "sms", body)
      } finally { done.finish() }
    }
  }
}

/** A tap on a label inside the notification. */
class LabelReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getLongExtra("id", 0)
    val label = intent.getStringExtra("label") ?: return
    val done = goAsync()
    thread {
      try {
        Store.get(context).save("tx", mapOf("id" to id, "label" to label))
        Notices.clear(context, id)
        ThumbaMoneyModule.changed()
      } finally { done.finish() }
    }
  }
}

/** Optional. Reads alerts from bank apps, and bank emails as far as the notification shows them. Everything else is ignored. */
class AlertListener : NotificationListenerService() {
  override fun onNotificationPosted(n: StatusBarNotification) {
    if (n.packageName == packageName || n.packageName == Telephony.Sms.getDefaultSmsPackage(this)) return
    val email = n.packageName in emailApps
    val app = runCatching { packageManager.getApplicationLabel(packageManager.getApplicationInfo(n.packageName, 0)).toString() }.getOrDefault("")
    // Chat apps can show any text a stranger types, so only email apps and the banks' own apps count.
    val x = n.notification.extras
    val title = x.getCharSequence("android.title")?.toString().orEmpty()
    val provider = Providers.forText(if (email) title else app) ?: return
    val lines = x.getCharSequenceArray("android.textLines")?.joinToString("\n").orEmpty()
    val body = listOf(x.getCharSequence("android.bigText")?.toString(), x.getCharSequence("android.text")?.toString(), lines).firstOrNull { !it.isNullOrBlank() } ?: return
    val at = n.postTime
    thread {
      // With Gmail connected the whole email can be read. The notification is only the bell.
      if (email && Mailbox.connected(Store.get(applicationContext)) && runCatching { Mailbox.read(applicationContext) }.isSuccess) return@thread
      val r = Reader.read(body) ?: return@thread
      Collect.arrived(applicationContext, Store.get(applicationContext).accountFor(provider), at, r, if (email) "email" else "app", body)
    }
  }

  private val emailApps = setOf(
    "com.google.android.gm", "com.google.android.gm.lite", "com.microsoft.office.outlook", "com.yahoo.mobile.client.android.mail", "com.samsung.android.email.provider",
  )
}

/** "Add to Thumba" in the share menu and on selected text, so an old email can be added by hand. */
class AddTextActivity : Activity() {
  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    val text = (intent.getStringExtra(Intent.EXTRA_TEXT) ?: intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString()).orEmpty().take(4000)
    if (text.isBlank()) Toast.makeText(this, "There was no text to add", Toast.LENGTH_SHORT).show()
    else startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("thumba:///add?text=" + Uri.encode(text))).setPackage(packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    finish()
  }
}
