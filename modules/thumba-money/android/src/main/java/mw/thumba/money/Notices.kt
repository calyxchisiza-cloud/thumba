package mw.thumba.money

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat

object Notices {
  private const val ASK = "ask"
  private const val WARN = "warn"

  val labels = mapOf(
    "food" to "Food", "transport" to "Transport", "airtime" to "Airtime", "rent" to "Rent", "bills" to "Bills", "family" to "Family", "business" to "Business",
    "health" to "Health", "school" to "School", "fun" to "Fun", "clothes" to "Clothes", "giving" to "Giving", "saving" to "Savings", "loan" to "Loan",
    "cash" to "Kept as cash", "other" to "Other", "salary" to "Salary", "gift" to "Gift", "sale" to "Sold something", "borrowed" to "Borrowed",
  )

  private fun manager(c: Context) = c.getSystemService(NotificationManager::class.java)

  private fun channels(c: Context) = manager(c).createNotificationChannels(listOf(
    NotificationChannel(ASK, "What was it for?", NotificationManager.IMPORTANCE_DEFAULT),
    NotificationChannel(WARN, "Spending warnings", NotificationManager.IMPORTANCE_HIGH),
  ))

  fun kwacha(tambala: Long): String = "K" + "%,d".format(java.util.Locale.US, Math.round(tambala / 100.0))

  private fun open(c: Context, path: String, code: Int) = PendingIntent.getActivity(
    c, code, Intent(Intent.ACTION_VIEW, Uri.parse("thumba:///$path")).setPackage(c.packageName), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  private fun build(c: Context, channel: String, title: String, body: String) = NotificationCompat.Builder(c, channel)
    .setSmallIcon(R.drawable.thumba_notice).setColor(0xFF1B34C8.toInt()).setContentTitle(title).setContentText(body)
    .setStyle(NotificationCompat.BigTextStyle().bigText(body)).setAutoCancel(true)
    .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)

  fun ask(c: Context, id: Long) {
    val s = Store.get(c)
    val t = s.tx(id) ?: return
    channels(c)
    val incoming = t["incoming"] == 1.0
    val amount = kwacha((t["amount"] as Double).toLong())
    val party = t["party"] as String
    val title = when {
      incoming -> if (party.isEmpty()) "$amount came in" else "$amount from $party"
      party.isEmpty() || t["type"] == "withdrawal" -> if (t["type"] == "withdrawal") "$amount withdrawn" else "$amount went out"
      else -> "$amount to $party"
    }
    val n = build(c, ASK, title, "${s.accountName(t["account"] as String)}. ${if (incoming) "Where did it come from?" else "What was it for?"}")
      .setContentIntent(open(c, "tx/$id", id.toInt()))
    s.likelyLabels(id).forEachIndexed { i, label ->
      val tap = Intent(c, LabelReceiver::class.java).putExtra("id", id).putExtra("label", label)
      n.addAction(0, labels[label] ?: label, PendingIntent.getBroadcast(c, (id * 4 + i).toInt(), tap, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
    }
    manager(c).notify("tx", id.toInt(), n.build())
  }

  fun clear(c: Context, id: Long) = manager(c).cancel("tx", id.toInt())

  fun overspending(c: Context, spent: Long, normal: Long) {
    channels(c)
    manager(c).notify("warn", 1, build(c, WARN, "You have spent ${kwacha(spent)} today", "A normal day for you is ${kwacha(normal)}. Can the next one wait until tomorrow?")
      .setPriority(NotificationCompat.PRIORITY_HIGH).setContentIntent(open(c, "spending", 1)).build())
  }
}
