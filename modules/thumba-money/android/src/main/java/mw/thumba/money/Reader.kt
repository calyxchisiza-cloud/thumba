package mw.thumba.money

/** One money message, understood. Amounts are in tambala (1 kwacha = 100) so sums are always exact. */
data class Reading(
  val amount: Long,
  val incoming: Boolean,
  val type: String,
  val party: String,
  val fee: Long,
  val balance: Long?,
  val ref: String,
  /** What the sender wrote as the reason. */
  val note: String = "",
  /** Set only when the message itself settles what the money was. */
  val label: String = "",
)

data class Provider(
  val id: String, val name: String, val kind: String, val senders: List<String>, val words: List<String>,
  /** The exact addresses this bank sends alerts from. No other email in a connected mailbox is ever fetched. */
  val emails: List<String> = emptyList(),
)

/** A lender's message about what is still owed. */
data class Owed(val lender: String, val amount: Long, val due: Long?)

object Providers {
  /** Airtel Money, Mpamba, National Bank and FDH were checked against real messages in December 2026. The other sender names are guesses. */
  val all = listOf(
    Provider("airtel", "Airtel Money", "wallet", listOf("airtelmoney", "airtelmw", "airtel"), listOf("airtel money", "airtelmoney")),
    Provider("mpamba", "TNM Mpamba", "wallet", listOf("mpamba", "tnmmpamba", "tnm"), listOf("mpamba")),
    Provider("nbm", "National Bank", "bank", listOf("626626", "626", "nbm", "nbmplc", "natbank", "nationalbank", "nationalbnk", "mo626"),
      listOf("national bank of malawi", "nbm plc", "natbank", "mo626", "mo626ice"), listOf("mo626alerts@natbankmw.com")),
    Provider("standard", "Standard Bank", "bank", listOf("standardbank", "standardbnk", "stdbank", "stanbic"), listOf("standard bank")),
    Provider("fdh", "FDH Bank", "bank", listOf("fdhalert", "fdh", "fdhbank", "52525"), listOf("fdh bank", "fdh")),
    Provider("nbs", "NBS Bank", "bank", listOf("nbs", "nbsbank"), listOf("nbs bank")),
    Provider("firstcapital", "First Capital Bank", "bank", listOf("firstcapital", "fcb", "firstcap"), listOf("first capital bank")),
    Provider("ecobank", "Ecobank", "bank", listOf("ecobank"), listOf("ecobank")),
    Provider("cdh", "CDH Investment Bank", "bank", listOf("cdh", "cdhbank", "cdhib"), listOf("cdh investment bank")),
    Provider("centenary", "Centenary Bank", "bank", listOf("centenary", "centenarybk", "centenarybank"), listOf("centenary bank")),
  )

  fun byId(id: String) = all.firstOrNull { it.id == id }

  fun key(sender: String) = sender.lowercase().filter(Char::isLetterOrDigit)

  /** Anyone can send "You have received MK50,000" from an ordinary number, so those are never trusted. */
  fun isPhoneNumber(sender: String): Boolean {
    val digits = sender.count(Char::isDigit)
    return digits >= 7 && sender.none(Char::isLetter)
  }

  fun forSender(sender: String): Provider? {
    if (isPhoneNumber(sender)) return null
    val k = key(sender)
    return all.firstOrNull { p -> p.senders.any { it == k } }
      ?: all.firstOrNull { p -> p.senders.any { it.length >= 6 && it.any(Char::isLetter) && k.startsWith(it) } }
  }

  fun forText(text: String): Provider? {
    val t = text.lowercase()
    return all.firstOrNull { p -> p.words.any { Regex("\\b${Regex.escape(it)}\\b").containsMatchIn(t) } }
  }
}

/** Reads a transaction message by fixed rules: find the money, decide what each figure is, then find who and which way. */
object Reader {
  /** Raise this when the rules change, so messages already saved are read again. */
  const val VERSION = 3

  private const val NUM = "(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)"
  private val I = RegexOption.IGNORE_CASE
  private val money = Regex("(?<![A-Za-z])(?:MWK|MK|K)[\\s.:]{0,2}$NUM(?![\\d%])|(?<![\\w.,])$NUM\\s?(?:MWK|MK|Kwacha)\\b", I)
  private val bareFee = Regex("\\b(?:fees?|charges?|levy|cost)\\b[^\\d\\n]{0,14}?$NUM", I)
  private val bareBalance = Regex("\\bbal(?:ance)?\\b[^\\d\\n]{0,24}?$NUM", I)
  /** What can really be used, when a bank gives several balances. */
  private val available = Regex("\\bavail(?:able)?\\.?\\s*bal(?:ance)?\\b[^\\d\\n]{0,12}?$NUM", I)
  private val balanceBefore = Regex("\\b(?:bal|balance)\\b[^\\d]{0,28}$", I)
  private val feeBefore = Regex("\\b(?:fees?|charges?|charged|levy|cost|tax|vat|commission)\\b[^\\d]{0,18}$", I)
  /** "Received MWK1000 and MWK100 withdrawal fee": the sender also gave you the fee. */
  private val feeGift = Regex("^\\s*withdrawal fee\\s+from\\b", I)

  private val ignore = listOf(
    "one time", "one-time", "otp", "verification code", "declined", "failed", "unsuccessful", "not successful", "insufficient",
    "could not be", "was not completed", "has been cancelled", "you qualify", "you can borrow", "stand a chance", "chance to win",
    "to win", "win up to", "wants to", "has requested", "is requesting", "is due", "will be debited", "will be deducted", "outstanding", "repay your", "limit is",
  ).map { Regex("\\b${Regex.escape(it)}\\b") }
  /** Airtime somebody put on the phone. It is not money: no wallet or bank balance changes. */
  private val airtimeGift = Regex("\\brecharged your\\b|\\bof top[- ]?up from\\b|\\breceived airtime\\b|\\breceived (?:app only )?bundle\\b|\\breceived a gift of\\b|\\bsubscriber transferred\\b", I)
  private val incoming = Regex("\\b(?:received|credited|credit|deposited|deposit|cash[- ]?in|refunded|reversed|reversal|topped up|mwalandira)\\b", I)
  private val outgoing = Regex("\\b(?:sent|paid|payment|debited|debit|withdrawn|withdrew|withdrawal|withdraw|cash[- ]?out|purchased?|bought|transferred|transfer|spent|airtime top[- ]?up|mwatumiza|mwatulutsa|mwalipira)\\b", I)
  private val refs = Regex("\\b(?:ref(?:erence)?(?:\\s*(?:no|number))?|trans(?:action)?\\.?\\s*id|txn\\.?\\s*id|txnid|tid|trans\\.?\\s*ref)\\b[\\s.:#-]*(?:is\\s+)?([A-Z0-9][A-Z0-9.\\-/]{4,})", I)
  private val longRef = Regex("\\b[A-Z]{2}\\d{6}\\.\\d{4}\\.[A-Z0-9]+")
  private val leadingRef = Regex("^([A-Z]{2}\\d{6}\\.\\d{4}\\.[A-Z0-9]+)\\b")
  private val betting = Regex("premier\\s?bet|\\bbetting\\b|\\bbetway\\b|\\bbetika\\b|\\b888bets?\\b|\\bworld ?star ?bet", I)
  private val electronic = Regex("\\bDescription:\\s*Electronic Transfer\\b", I)
  private val lenders = Regex("\\bkut?chova\\b|\\bndikankhe\\b|\\binstaloan\\b", I)

  fun toTambala(s: String): Long {
    val parts = s.replace(",", "").split('.')
    return parts[0].toLong() * 100 + (parts.getOrNull(1)?.padEnd(2, '0')?.take(2)?.toLong() ?: 0)
  }

  /** Real alerts sometimes miss a space: "MWK200to 099...", "Mo626of MWK". */
  private fun clean(raw: String) = raw.replace(Regex("[|*]"), " ").replace(Regex("\\s+"), " ").replace(Regex("(\\d)(to|from|of)\\b"), "$1 $2").trim()

  fun read(raw: String): Reading? {
    val text = clean(raw)
    val low = text.lowercase()
    if (ignore.any { it.containsMatchIn(low) } || airtimeGift.containsMatchIn(text)) return null

    var amount: Long? = null
    var fee: Long? = null
    var balance: Long? = available.find(text)?.groupValues?.get(1)?.let(::toTambala)
    // A reference such as PP260313.0750.K12345 is not K12,345. Same-length blanks keep every position right.
    val plain = longRef.replace(text) { " ".repeat(it.value.length) }
    for (m in money.findAll(plain)) {
      val v = runCatching { toTambala(m.groupValues[1].ifEmpty { m.groupValues[2] }) }.getOrNull() ?: continue
      val before = plain.substring(maxOf(0, m.range.first - 40), m.range.first)
      when {
        balanceBefore.containsMatchIn(before) -> if (balance == null) balance = v
        feeBefore.containsMatchIn(before) -> fee = (fee ?: 0) + v
        amount == null -> amount = v
        feeGift.containsMatchIn(text.substring(m.range.last + 1)) -> amount += v
      }
    }
    if (amount == null || amount <= 0L) return null
    if (fee == null) fee = bareFee.find(text)?.groupValues?.get(1)?.let(::toTambala)
    if (balance == null) balance = bareBalance.find(text)?.groupValues?.get(1)?.let(::toTambala)
    val ref = (refs.find(text) ?: leadingRef.find(text))?.groupValues?.get(1)?.trimEnd('.', '-', '/')?.uppercase().orEmpty()
    // Adverts mention money too, but only a real alert gives a reference, a balance or an account.
    if (balance == null && ref.isEmpty() && !Regex("\\b(?:acc|acct|a/c|account)\\b", I).containsMatchIn(text)) return null

    val side = Regex("\\d\\s?(DR|CR)\\b").find(text)?.groupValues?.get(1)
    val i = incoming.find(text)?.range?.first
    val o = outgoing.find(text)?.range?.first
    if (side == null && i == null && o == null) return null
    val reversed = Regex("\\brevers(?:ed|al)\\b|\\brefund", I).containsMatchIn(text)
    val isIn = when {
      side != null -> side == "CR"
      reversed -> true
      Regex("\\b(?:been|account|is)\\s+credited\\b", I).containsMatchIn(text) -> true
      Regex("\\b(?:been|account|is)\\s+debited\\b", I).containsMatchIn(text) -> false
      else -> i != null && (o == null || i < o)
    }

    val type = when {
      reversed && isIn -> "refund"
      isIn && Regex("\\bdeposited\\b|cash[- ]?in\\b").containsMatchIn(low) -> "deposit"
      isIn -> "received"
      // Airtel words an agent withdrawal as "sent", but its reference starts with CO.
      ref.startsWith("CO2") || Regex("\\bwithdr|cash[- ]?out|mwatulutsa|\\batm\\b").containsMatchIn(low) -> "withdrawal"
      Regex("\\bairtime|\\bbundle").containsMatchIn(low) -> "airtime"
      Regex("\\bbill\\b|\\bescom\\b|water board|\\bdstv\\b|\\bgotv\\b|\\bpaid\\b|\\bpayment\\b|\\bpurchase|\\bmerchant\\b|\\bpos\\b|\\btowards\\b").containsMatchIn(low) -> "payment"
      else -> "sent"
    }
    val label = when {
      type == "refund" -> "refund"
      type == "airtime" -> "airtime"
      // National Bank words a betting payout only as "Electronic Transfer". The email never names the company.
      betting.containsMatchIn(text) || (isIn && electronic.containsMatchIn(text)) -> "betting"
      lenders.containsMatchIn(text) -> if (isIn) "borrowed" else "loanpaid"
      else -> ""
    }
    val (party, note) = described(text, type) ?: (party(text, isIn, type) to "")
    return Reading(amount, isIn, type, party, fee ?: 0, balance, ref, note, label)
  }

  /** National Bank puts who and why in one "Description" (email) or "Desc" (SMS). */
  private fun described(text: String, type: String): Pair<String, String>? {
    val d = Regex("\\bDesc(?:ription)?:\\s*(.*?)\\s*(?:Ref(?:erence)?:|$)", I).find(text)?.groupValues?.get(1)?.trim(' ', '.') ?: return null
    fun words(s: String) = s.replace(Regex("[\\s.]+$|^[\\s.]+"), "")
    Regex("\\bFrom:\\s*(.+?)\\s*(?:Phone:\\s*\\+?\\d+\\s*(.*))?$", I).find(d)?.let { return tidy(it.groupValues[1]) to words(it.groupValues[2]) }
    Regex("\\bFromAcct:\\s*(.+?)\\s*Date/Time", I).find(text)?.let { return tidy(it.groupValues[1]) to words(d) }
    Regex("^VISANET PURCHASE\\s+(.+)$", I).find(d)?.let { m ->
      // "FACEBK AB12CDE345": the code changes every time, the shop does not.
      val shop = m.groupValues[1].split(' ').filterNot { it.length >= 7 && it.any(Char::isDigit) && it.none(Char::isLowerCase) }.joinToString(" ").ifEmpty { m.groupValues[1] }
      return (if (shop.equals("FACEBK", true)) "Facebook" else tidy(shop)) to ""
    }
    Regex("\\bto (Agent \\d+)", I).find(d)?.let { return it.groupValues[1] to "" }
    Regex("^Mobile Money Transfer to\\s*(\\+?\\d+)", I).find(d)?.let { return it.groupValues[1] to "" }
    if (d.startsWith("Electronic Transfer", true)) return "Electronic transfer" to ""
    val why = words(d.replace(Regex("^(?:Funds Transfer|NBM Account Transfer) by Mo626", I), ""))
    Regex("\\bTo Acct:\\s*(\\d+)", I).find(text)?.let { return "Account ${it.groupValues[1]}" to why }
    if (why.isEmpty()) return (if (type == "withdrawal") "Cash withdrawal" else "Bank transfer") to ""
    return (if (why.any(Char::isLetter)) why.take(48).replaceFirstChar(Char::uppercase) else why) to ""
  }

  private val stop = Regex("(?i)\\s+(?:on|at|using|via|dated|date|ref|reference|trans|txn|your|new|bal|balance|fee|charge|with|has|have|was|is|and|for|from|to|into|by|amount|mwk|mk)\\b.*$")

  private fun party(text: String, isIn: Boolean, type: String): String {
    if (type == "airtime") return "Airtime"
    Regex("^(.{2,48}?) has deposited\\b", I).find(text)?.let { return tidy(it.groupValues[1]) }
    Regex("\\bsent: (\\d+) ([A-Z][A-Z .'-]+?) on\\b").find(text)?.let { return "${tidy(it.groupValues[2])}, agent ${it.groupValues[1]}" }
    val leads = when {
      isIn -> listOf("from", "by")
      type == "withdrawal" -> listOf("from agent", "at agent", "agent", "at", "from")
      else -> listOf("towards", "to", "paid to", "at", "for")
    }
    for (lead in leads) for (m in Regex("(?i)\\b$lead[:\\s]+").findAll(text)) {
      // "to 0991234567, JANE PHIRI on": the name says more than the number.
      val rest = text.substring(m.range.last + 1).replace(Regex("^\\+?\\d{9,}\\s*,\\s*(?=[A-Za-z])"), "")
      if (Regex("(?i)^(?:your|you|the|a/c|acc|account|mwk|mk|k?\\d+[,.]\\d|\\d{1,2}[:/-])").containsMatchIn(rest)) continue
      val name = rest.split(Regex("[.;,(\\n]|\\s-\\s|:\\s"), 2)[0].replace(stop, "").trim()
      if (name.length in 2..48 && (name.any(Char::isLetter) || name.count(Char::isDigit) >= 6)) return tidy(name)
    }
    return if (type == "withdrawal") "Cash withdrawal" else ""
  }

  private fun tidy(raw: String): String {
    val name = raw.replace(Regex("^(?:(?:MR|MRS|MS|MISS|DR)\\s+)+(?=\\w{2})"), "")
    val short = if (name.any(Char::isLetter)) name.replace(Regex("\\s*\\+?\\d{9,}\\s*"), " ").trim() else name
    val mixed = short.any(Char::isLowerCase)
    return short.split(' ').joinToString(" ") { w ->
      if (w.any(Char::isLowerCase) || (w.length <= 3 && (mixed || w.none { it in "AEIOU" }))) w else w.lowercase().replaceFirstChar(Char::uppercase)
    }
  }

  /** When the message says it happened. Banks sometimes write a day that has not come yet, so it is never later than now. */
  fun dayIn(raw: String, now: Long): Long? {
    val text = clean(raw)
    val iso = Regex("\\b(20\\d{2})-?(0[1-9]|1[0-2])-?(0[1-9]|[12]\\d|3[01])\\b").find(text)
    val local = Regex("\\b(\\d{1,2})/(\\d{1,2})/(20\\d{2}|\\d{2})\\b(?:\\s+(\\d{1,2}):(\\d{2})(?::\\d{2})?(?:\\s*(AM|PM)\\b)?)?", I).find(text)
    val c = java.util.GregorianCalendar()
    c.isLenient = false
    val at = runCatching {
      if (local != null) {
        val (d, m, y, h, min, half) = local.destructured
        val hour = if (h.isEmpty()) 12 else if (half.isEmpty()) h.toInt() else h.toInt() % 12 + (if (half.equals("PM", true)) 12 else 0)
        c.clear(); c.set(y.toInt().let { if (it < 100) it + 2000 else it }, m.toInt() - 1, d.toInt(), hour, min.ifEmpty { "0" }.toInt())
      } else if (iso != null) {
        val (y, m, d) = iso.destructured
        c.clear(); c.set(y.toInt(), m.toInt() - 1, d.toInt(), 12, 0)
      } else return null
      c.timeInMillis
    }.getOrNull() ?: return null
    return minOf(at, now)
  }

  /** "Please repay MWK 5600 by 29/10/26." Null when the message is not a lender saying what is owed. */
  fun owed(sender: String, raw: String): Owed? {
    if (!lenders.containsMatchIn(sender)) return null
    val text = clean(raw)
    val amount = Regex("\\b(?:pay amount|repay|loan of)\\s+MWK\\s*$NUM", I).find(text)?.groupValues?.get(1)?.let(::toTambala) ?: return null
    val due = Regex("\\b(?:by|before)\\s+(\\d{1,2})/(\\d{1,2})/(\\d{2,4})", I).find(text)?.groupValues?.let { (_, d, m, y) ->
      java.util.GregorianCalendar(y.toInt().let { if (it < 100) it + 2000 else it }, m.toInt() - 1, d.toInt()).timeInMillis
    }
    return Owed(sender.lowercase().replaceFirstChar(Char::uppercase), amount, due)
  }
}
