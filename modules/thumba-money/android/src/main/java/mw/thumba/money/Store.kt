package mw.thumba.money

import android.content.ContentValues
import android.content.Context
import android.content.SharedPreferences
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import kotlin.math.abs

/** Everything is kept in this app's private storage on the phone. The app never uploads it. */
class Store private constructor(context: Context) : SQLiteOpenHelper(context, "thumba.db", null, 2) {
  val prefs: SharedPreferences = context.getSharedPreferences("thumba", Context.MODE_PRIVATE)

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL("CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, provider TEXT NOT NULL DEFAULT '', hidden INTEGER NOT NULL DEFAULT 0)")
    // A balance somebody told us at a moment in time: typed in by the owner, or stated in a message.
    db.execSQL("CREATE TABLE balances (id INTEGER PRIMARY KEY, account TEXT NOT NULL, at INTEGER NOT NULL, amount INTEGER NOT NULL, manual INTEGER NOT NULL)")
    db.execSQL("""CREATE TABLE tx (id INTEGER PRIMARY KEY, account TEXT NOT NULL, at INTEGER NOT NULL, amount INTEGER NOT NULL, incoming INTEGER NOT NULL,
      type TEXT NOT NULL, party TEXT NOT NULL DEFAULT '', fee INTEGER NOT NULL DEFAULT 0, balance INTEGER, ref TEXT NOT NULL DEFAULT '',
      label TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', feeling TEXT NOT NULL DEFAULT '', source TEXT NOT NULL, raw TEXT NOT NULL DEFAULT '',
      pair INTEGER, removed INTEGER NOT NULL DEFAULT 0)""")
    db.execSQL("CREATE INDEX tx_at ON tx (at)")
    db.execSQL("CREATE INDEX tx_account ON tx (account, at)")
    db.execSQL("CREATE TABLE plans (id INTEGER PRIMARY KEY, name TEXT NOT NULL, icon TEXT NOT NULL, amount INTEGER NOT NULL, saved INTEGER NOT NULL DEFAULT 0, due INTEGER, createdAt INTEGER NOT NULL, doneAt INTEGER, wasGoal INTEGER NOT NULL DEFAULT 0)")
    db.execSQL("CREATE TABLE steps (id INTEGER PRIMARY KEY, plan INTEGER NOT NULL, name TEXT NOT NULL, amount INTEGER NOT NULL, doneAt INTEGER)")
    db.execSQL("CREATE TABLE limits (label TEXT PRIMARY KEY, amount INTEGER NOT NULL)")
    db.execSQL("CREATE TABLE bills (id INTEGER PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL, day INTEGER NOT NULL, paidAt INTEGER)")
    db.execSQL("CREATE TABLE senders (sender TEXT PRIMARY KEY, account TEXT NOT NULL)")
    loans(db)
  }

  /** What a lender last said is owed. 0 means paid. */
  private fun loans(db: SQLiteDatabase) = db.execSQL("CREATE TABLE loans (lender TEXT PRIMARY KEY, amount INTEGER NOT NULL, due INTEGER, at INTEGER NOT NULL)")

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) { if (oldVersion < 2) loans(db) }

  fun rows(table: String, where: String = "", order: String = ""): List<Map<String, Any?>> =
    readableDatabase.rawQuery("SELECT * FROM $table" + (if (where.isEmpty()) "" else " WHERE $where") + (if (order.isEmpty()) "" else " ORDER BY $order"), null).use { c ->
      buildList { while (c.moveToNext()) add((0 until c.columnCount).associate { c.getColumnName(it) to value(c, it) }) }
    }

  private fun value(c: Cursor, i: Int): Any? = when (c.getType(i)) {
    Cursor.FIELD_TYPE_NULL -> null
    Cursor.FIELD_TYPE_INTEGER -> c.getLong(i).toDouble()
    else -> c.getString(i)
  }

  private fun values(m: Map<String, Any?>) = ContentValues().apply {
    for ((k, v) in m) {
      require(k.all(Char::isLetter)) { "Bad column" }
      when (v) {
        null -> putNull(k)
        is Boolean -> put(k, if (v) 1 else 0)
        is Number -> put(k, v.toLong())
        else -> put(k, v.toString())
      }
    }
  }

  /** Adds a row, or changes only the given columns when the row exists. */
  fun save(table: String, row: Map<String, Any?>): Long {
    val key = keyOf(table)
    val id = row[key]
    val db = writableDatabase
    if (id != null) {
      val arg = if (id is Number) id.toLong().toString() else id.toString()
      val rest = row - key
      if (rest.isNotEmpty() && db.update(table, values(rest), "$key = ?", arrayOf(arg)) > 0) {
        if (table == "tx") afterLabel(arg.toLong())
        return arg.toLongOrNull() ?: 0
      }
    }
    val new = db.insertOrThrow(table, null, values(row))
    if (table == "tx") { afterLabel(new); pairTransfers() }
    return new
  }

  fun remove(table: String, id: Any) {
    val arg = if (id is Number) id.toLong().toString() else id.toString()
    if (table == "tx") {
      // Kept but hidden, so reading the inbox again does not bring it back.
      writableDatabase.execSQL("DELETE FROM tx WHERE source = 'cash' AND pair = ?", arrayOf(arg))
      writableDatabase.execSQL("UPDATE tx SET pair = NULL, type = CASE WHEN incoming = 1 THEN 'received' ELSE 'sent' END, label = '' WHERE pair = ? AND label = 'transfer'", arrayOf(arg))
      writableDatabase.execSQL("UPDATE tx SET removed = 1, pair = NULL WHERE id = ?", arrayOf(arg))
    } else {
      if (table == "plans") writableDatabase.delete("steps", "plan = ?", arrayOf(arg))
      writableDatabase.delete(table, "${keyOf(table)} = ?", arrayOf(arg))
    }
  }

  private fun keyOf(table: String) = when (table) {
    "limits" -> "label"
    "senders" -> "sender"
    "loans" -> "lender"
    "accounts", "balances", "tx", "plans", "steps", "bills" -> "id"
    else -> throw IllegalArgumentException("Unknown table $table")
  }

  /** "I kept it as cash" moves the money into the Cash account instead of counting it as spent. */
  private fun afterLabel(id: Long) {
    val t = one("SELECT label, amount, at, incoming, source, account, party FROM tx WHERE id = $id") ?: return
    val db = writableDatabase
    // The bank never names the sender of these, so the owner says it once and the rest follow.
    if (t[6] == Reader.ELECTRONIC && t[0] !in setOf("", "cash", "transfer"))
      db.execSQL("UPDATE tx SET label = ? WHERE party = ? AND incoming = ? AND label = '' AND removed = 0", arrayOf<Any?>(t[0], t[6], t[3]))
    if (t[4] == "cash") return
    val twin = one("SELECT id FROM tx WHERE source = 'cash' AND pair = $id")
    val keep = t[0] == "cash" && t[3] == "0" && t[5] != "cash"
    if (keep) {
      account("cash", "Cash", "cash", "")
      val row = ContentValues().apply { put("account", "cash"); put("at", t[2]); put("amount", t[1]); put("incoming", 1); put("type", "received"); put("party", "Withdrawn cash"); put("label", "transfer"); put("source", "cash"); put("pair", id) }
      if (twin == null) db.insert("tx", null, row) else db.update("tx", row, "id = ?", arrayOf(twin[0]))
    } else if (twin != null) db.delete("tx", "id = ?", arrayOf(twin[0]))
  }

  private fun one(sql: String, vararg args: String): List<String?>? =
    readableDatabase.rawQuery(sql, args).use { c -> if (c.moveToFirst()) (0 until c.columnCount).map { c.getString(it) } else null }

  fun account(id: String, name: String, kind: String, provider: String) {
    writableDatabase.insertWithOnConflict("accounts", null, ContentValues().apply {
      put("id", id); put("name", name); put("kind", kind); put("provider", provider)
    }, SQLiteDatabase.CONFLICT_IGNORE)
  }

  private fun lastLabel(party: String, incoming: Boolean) =
    one("SELECT label FROM tx WHERE party = ? AND incoming = ? AND removed = 0 AND label NOT IN ('', 'cash', 'transfer') ORDER BY at DESC LIMIT 1", party, if (incoming) "1" else "0")?.get(0).orEmpty()

  fun accountName(id: String) = one("SELECT name FROM accounts WHERE id = ?", id)?.get(0).orEmpty()

  /** Which account a sender belongs to, or null when we do not know it. */
  fun accountFor(sender: String): String? {
    if (Providers.isPhoneNumber(sender)) return null
    one("SELECT account FROM senders WHERE sender = ?", Providers.key(sender))?.let { return it[0]!!.ifEmpty { null } }
    return Providers.forSender(sender)?.let(::accountFor)
  }

  fun accountFor(p: Provider): String { account(p.id, p.name, p.kind, p.id); return p.id }

  /** Saves a message as a transaction. Returns its id, or null when we already have it. */
  fun add(account: String, at: Long, r: Reading, source: String, raw: String): Long? {
    val db = writableDatabase
    val day = 24 * 3600_000L
    // The same message again. Removed ones count too, so they stay removed.
    if (one("SELECT id FROM tx WHERE account = ? AND instr(raw, ?) > 0 AND at BETWEEN ? AND ?", account, raw, "${at - day}", "${at + day}") != null) return null
    val same = arrayOf(account, "${r.amount}", if (r.incoming) "1" else "0")
    // A fee already joined to its payment, told again.
    if (!r.incoming && one("SELECT id FROM tx WHERE account = ? AND incoming = 0 AND fee = ? AND ((ref <> '' AND ref = ?) OR (? = '' AND source <> ? AND at BETWEEN ? AND ?))",
        account, "${r.amount}", r.ref, r.ref, source, "${at - 20 * 60_000}", "${at + 20 * 60_000}") != null) return null
    // The same payment told twice, for example by SMS and by email.
    val twin = (if (r.ref.isEmpty()) null else one("SELECT id, balance FROM tx WHERE account = ? AND amount = ? AND incoming = ? AND ref = ?", *same, r.ref))
      ?: one("SELECT id, balance FROM tx WHERE account = ? AND amount = ? AND incoming = ? AND (source <> ? OR ? <> '') AND source <> 'cash' AND at BETWEEN ? AND ? AND (ref = '' OR ? = '') LIMIT 1",
        *same, source, r.ref, "${at - 20 * 60_000}", "${at + 20 * 60_000}", r.ref)
    if (twin != null) {
      if (twin[1] == null && r.balance != null) db.execSQL("UPDATE tx SET balance = ? WHERE id = ?", arrayOf<Any?>(r.balance, twin[0]))
      // A notification shows only the start of an email, so the full one fills in who and why.
      if (r.party.isNotEmpty()) db.execSQL("UPDATE tx SET party = ?, type = ?, raw = ?, label = CASE label WHEN '' THEN ? ELSE label END, note = CASE note WHEN '' THEN ? ELSE note END WHERE id = ? AND party = ''",
        arrayOf<Any?>(r.party, r.type, raw, r.label, r.note, twin[0]))
      if (r.ref.isNotEmpty()) db.execSQL("UPDATE tx SET ref = ? WHERE id = ? AND ref = ''", arrayOf<Any?>(r.ref, twin[0]))
      if (r.ref.isNotEmpty()) joinFee(account, r.ref)
      return null
    }
    val id = db.insertOrThrow("tx", null, ContentValues().apply {
      put("account", account); put("at", at); put("amount", r.amount); put("incoming", if (r.incoming) 1 else 0); put("type", r.type)
      put("party", r.party); put("fee", r.fee); put("balance", r.balance); put("ref", r.ref); put("source", source); put("raw", raw)
      put("label", r.label.ifEmpty { if (r.party == Reader.ELECTRONIC) lastLabel(r.party, r.incoming) else "" }); put("note", r.note)
    })
    if (r.incoming || r.ref.isEmpty()) return id
    val kept = joinFee(account, r.ref) ?: return id
    // Ask about the payment, never about its fee.
    return if (one("SELECT amount FROM tx WHERE id = $kept")?.get(0) == "${r.amount}") kept else null
  }

  /**
   * National Bank sends the payment and its fee as two debits with one reference. The smaller one is the fee.
   * The older row stays, so a notification already on the screen still points at the right payment.
   */
  private fun joinFee(account: String, ref: String): Long? {
    val legs = rows("tx", "account = '${account.replace("'", "''")}' AND ref = '${ref.replace("'", "''")}' AND incoming = 0 AND removed = 0", "id")
    if (legs.size < 2) return null
    val main = legs.maxBy { it["amount"] as Double }
    val keep = legs.first()
    val id = (keep["id"] as Double).toLong()
    val others = legs.filter { it !== main }
    fun kept(column: String) = legs.map { it[column] as String }.firstOrNull { it.isNotEmpty() }.orEmpty()
    val newest = legs.filter { it["balance"] != null }.maxByOrNull { it["at"] as Double }?.get("balance") as Double?
    val db = writableDatabase
    db.update("tx", ContentValues().apply {
      put("amount", (main["amount"] as Double).toLong())
      put("fee", legs.sumOf { it["fee"] as Double }.toLong() + others.sumOf { it["amount"] as Double }.toLong())
      put("party", main["party"] as String); put("type", main["type"] as String)
      put("label", kept("label")); put("note", kept("note")); put("feeling", kept("feeling"))
      if (newest != null) put("balance", newest.toLong())
      put("raw", (listOf(main) + others).joinToString(JOIN) { it["raw"] as String })
    }, "id = ?", arrayOf("$id"))
    for (l in legs) if (l !== keep) {
      val gone = (l["id"] as Double).toLong()
      db.execSQL("UPDATE tx SET pair = ? WHERE pair = ?", arrayOf<Any?>(id, gone))
      if (l["pair"] != null) db.execSQL("UPDATE tx SET pair = ? WHERE id = ?", arrayOf<Any?>((l["pair"] as Double).toLong(), id))
      db.delete("tx", "id = ?", arrayOf("$gone"))
    }
    return id
  }

  /** After the reading rules improve, read the saved messages again. Labels, notes, plans and typed balances stay as they are. */
  fun reread() {
    if (prefs.getInt("reader", 1) >= Reader.VERSION) return
    val db = writableDatabase
    db.beginTransaction()
    try {
      for (t in rows("tx", "removed = 0 AND raw <> '' AND source IN ('sms', 'email', 'app')", "at")) {
        val id = (t["id"] as Double).toLong()
        val parts = (t["raw"] as String).split(JOIN)
        val r = Reader.read(parts[0])
        // It was never money, for example airtime somebody sent.
        if (r == null) { remove("tx", id); continue }
        db.update("tx", ContentValues().apply {
          put("amount", r.amount); put("incoming", if (r.incoming) 1 else 0); put("type", r.type); put("party", r.party); put("ref", r.ref)
          put("fee", r.fee + parts.drop(1).sumOf { Reader.read(it)?.amount ?: 0 })
          if (parts.size == 1) put("balance", r.balance)
          if ((t["label"] as String).isEmpty()) put("label", r.label)
          if ((t["note"] as String).isEmpty()) put("note", r.note)
        }, "id = ?", arrayOf("$id"))
      }
      for (g in rows("tx", "removed = 0 AND incoming = 0 AND ref <> '' AND source IN ('sms', 'email', 'app')").groupBy { it["account"] as String to it["ref"] as String })
        if (g.value.size > 1) joinFee(g.key.first, g.key.second)
      db.setTransactionSuccessful()
    } finally { db.endTransaction() }
    prefs.edit().putInt("reader", Reader.VERSION).commit()
  }

  /** Keeps only the newest thing a lender said. */
  fun owe(o: Owed, at: Long) {
    val old = rows("loans", "lender = '${o.lender.replace("'", "''")}'").firstOrNull()
    if (old != null && (old["at"] as Double).toLong() >= at) return
    // Kutchova repeats the old date after it has given more time, so the later date wins while the loan is open.
    val before = if (old != null && old["amount"] != 0.0) (old["due"] as Double?)?.toLong() else null
    save("loans", mapOf("lender" to o.lender, "amount" to o.amount, "due" to listOfNotNull(o.due, before).maxOrNull(), "at" to at))
  }

  /** Bank to wallet and back is moving money, not spending or earning. Match the two halves. */
  fun pairTransfers() {
    val db = writableDatabase
    val open = rows("tx", "removed = 0 AND pair IS NULL AND label = '' AND source <> 'cash'", "at")
    val used = HashSet<Any?>()
    val income = open.filter { it["incoming"] == 1.0 }
    val incoming = income.groupBy { it["amount"] }
    val byRef = income.filter { it["ref"] != "" }.groupBy { it["ref"] }
    for (o in open) {
      if (o["incoming"] == 1.0) continue
      val at = o["at"] as Double
      // The bank and the wallet quote the same reference. That is certain, so it comes before matching by time.
      val i = byRef[o["ref"]].orEmpty().firstOrNull { it["account"] != o["account"] && it["amount"] == o["amount"] && it["id"] !in used } ?: incoming[o["amount"]].orEmpty()
        .filter { it["account"] != o["account"] && it["id"] !in used && abs(it["at"] as Double - at) < 30 * 60_000 }
        .minByOrNull { abs(it["at"] as Double - at) } ?: continue
      used += i["id"]
      for ((a, b) in listOf(o to i, i to o)) db.execSQL("UPDATE tx SET label = 'transfer', pair = ? WHERE id = ?", arrayOf<Any?>((b["id"] as Double).toLong(), (a["id"] as Double).toLong()))
    }
  }

  fun tx(id: Long) = rows("tx", "id = $id").firstOrNull()

  /** The labels to offer first: what this person was labelled before, then what is used most. */
  fun likelyLabels(id: Long): List<String> {
    val t = tx(id) ?: return emptyList()
    val income = if (t["incoming"] == 1.0) 1 else 0
    val out = LinkedHashSet<String>()
    val skip = "label NOT IN ('', 'transfer', 'refund') AND removed = 0 AND incoming = $income"
    if ((t["party"] as String).isNotEmpty())
      one("SELECT label FROM tx WHERE party = ? AND $skip ORDER BY at DESC LIMIT 1", t["party"] as String)?.get(0)?.let(out::add)
    readableDatabase.rawQuery("SELECT label FROM tx WHERE $skip GROUP BY label ORDER BY COUNT(*) DESC LIMIT 3", null).use { c -> while (c.moveToNext()) out += c.getString(0) }
    out += if (income == 1) listOf("salary", "business", "gift") else if (t["type"] == "withdrawal") listOf("cash", "food", "transport") else listOf("food", "transport", "family")
    return out.take(3)
  }

  private val spent = "incoming = 0 AND removed = 0 AND label NOT IN ('transfer', 'cash', 'saving', 'loan', 'loanpaid')"

  fun spentBetween(from: Long, to: Long): Long =
    one("SELECT COALESCE(SUM(amount + fee), 0) FROM tx WHERE $spent AND at >= ? AND at < ?", "$from", "$to")!![0]!!.toLong()

  fun firstTxAt(): Long = one("SELECT COALESCE(MIN(at), 0) FROM tx")!![0]!!.toLong()

  fun wipe() {
    for (t in listOf("accounts", "balances", "tx", "plans", "steps", "limits", "bills", "senders", "loans")) writableDatabase.delete(t, null, null)
    prefs.edit().clear().commit()
  }

  companion object {
    /** Between the messages of one payment. */
    private const val JOIN = "\n\n· · ·\n\n"
    @Volatile private var instance: Store? = null
    fun get(context: Context): Store = instance ?: synchronized(this) { instance ?: Store(context.applicationContext).also { instance = it } }
  }
}
