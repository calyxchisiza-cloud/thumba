package mw.thumba.money

import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.text.SimpleDateFormat
import java.util.Base64
import java.util.Locale

class MailRefused(message: String) : IOException(message)

data class Letter(val uid: Long, val at: Long, val from: String, val text: String)

/** Just enough IMAP to find a bank's alerts. The mailbox is opened read-only and nothing in it is marked, moved or deleted. */
class Imap(input: InputStream, private val out: OutputStream) {
  private val input = BufferedInputStream(input)
  private var n = 0
  var validity = 0L
    private set

  init { line() }

  private fun line(): String {
    val b = ByteArrayOutputStream()
    while (true) {
      val c = input.read()
      if (c < 0) throw IOException("The mail server closed the connection")
      if (c == '\n'.code) break
      if (c != '\r'.code) b.write(c)
      if (b.size() > 1_000_000) throw IOException("The mail server sent too much")
    }
    return b.toString("ISO-8859-1")
  }

  private fun bytes(size: Int): String {
    if (size > 5_000_000) throw IOException("The email is too big")
    val b = ByteArray(size)
    var at = 0
    while (at < size) { val r = input.read(b, at, size - at); if (r < 0) throw IOException("The mail server closed the connection"); at += r }
    return String(b, Charsets.ISO_8859_1)
  }

  private class Reply(val line: String, val literals: List<String>)

  private fun ask(command: String): List<Reply> {
    val tag = "T${++n}"
    out.write("$tag $command\r\n".toByteArray(Charsets.UTF_8)); out.flush()
    val replies = ArrayList<Reply>()
    while (true) {
      var l = line()
      if (l.startsWith("$tag ")) {
        if (l.startsWith("$tag OK", true)) return replies
        throw if (command.startsWith("LOGIN ") && l.startsWith("$tag NO", true)) MailRefused("Gmail refused the sign-in") else IOException("The mail server refused the request")
      }
      val literals = ArrayList<String>()
      while (true) {
        val size = Regex("\\{(\\d+)\\}$").find(l)?.groupValues?.get(1)?.toInt() ?: break
        literals += bytes(size)
        l = l.substringBeforeLast('{') + line()
      }
      replies += Reply(l, literals)
    }
  }

  private fun quoted(s: String): String {
    require(s.none { it == '\r' || it == '\n' || it == '\u0000' }) { "Bad text" }
    return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\""
  }

  fun login(user: String, password: String) { ask("LOGIN ${quoted(user)} ${quoted(password)}") }

  /** "All Mail" has a different name in each language, so find it by its mark. It covers archived emails too, but not spam. */
  fun open() {
    val all = ask("LIST \"\" \"*\"").firstOrNull { it.line.contains("\\All", true) }?.line?.let { Regex("\"((?:[^\"\\\\]|\\\\.)*)\"$").find(it)?.groupValues?.get(1) }
    val r = ask("EXAMINE " + if (all == null) "INBOX" else "\"$all\"")
    validity = r.firstNotNullOfOrNull { Regex("UIDVALIDITY (\\d+)").find(it.line) }?.groupValues?.get(1)?.toLong() ?: 0
  }

  fun find(from: String, after: Long): List<Long> = ask("UID SEARCH UID ${after + 1}:* FROM ${quoted(from)}")
    .filter { it.line.startsWith("* SEARCH", true) }.flatMap { r -> r.line.substring(8).trim().split(' ').mapNotNull(String::toLongOrNull) }
    .filter { it > after }.distinct().sorted()

  fun read(uids: List<Long>): List<Letter> = ask("UID FETCH ${uids.joinToString(",")} (UID INTERNALDATE BODY.PEEK[])").mapNotNull { r ->
    val uid = Regex("\\bUID (\\d+)").find(r.line)?.groupValues?.get(1)?.toLong() ?: return@mapNotNull null
    val date = Regex("INTERNALDATE \"([^\"]+)\"").find(r.line)?.groupValues?.get(1)?.trim() ?: return@mapNotNull null
    val raw = r.literals.firstOrNull() ?: return@mapNotNull null
    val at = SimpleDateFormat("d-MMM-yyyy HH:mm:ss Z", Locale.US).parse(date)?.time ?: return@mapNotNull null
    Letter(uid, at, Mime.from(raw), Mime.text(raw))
  }

  fun close() { runCatching { ask("LOGOUT") } }
}

/** Turns a raw email into plain words. */
object Mime {
  private fun split(raw: String): Pair<Map<String, String>, String> {
    val end = Regex("\r?\n\r?\n").find(raw) ?: return emptyMap<String, String>() to raw
    val head = raw.substring(0, end.range.first).replace(Regex("\r?\n[ \t]+"), " ")
    return head.lines().filter { ':' in it }.associate { it.substringBefore(':').trim().lowercase() to it.substringAfter(':').trim() } to raw.substring(end.range.last + 1)
  }

  fun from(raw: String): String {
    val f = split(raw).first["from"].orEmpty()
    return (Regex("<([^<>]+)>\\s*$").find(f)?.groupValues?.get(1) ?: f).trim().lowercase()
  }

  fun text(raw: String): String = words(body(raw, 0))

  private fun body(raw: String, depth: Int): String {
    val (head, content) = split(raw)
    val type = head["content-type"] ?: "text/plain"
    if (type.startsWith("multipart/", true)) {
      val mark = Regex("boundary=(?:\"([^\"]+)\"|([^;\\s]+))", RegexOption.IGNORE_CASE).find(type)?.let { it.groupValues[1].ifEmpty { it.groupValues[2] } } ?: return ""
      if (depth > 4) return ""
      return content.split("--$mark").drop(1).filterNot { it.startsWith("--") }.map { body(it.trimStart('\r', '\n'), depth + 1) }.firstOrNull { it.isNotBlank() }.orEmpty()
    }
    if (!type.startsWith("text/", true)) return ""
    val charset = Regex("charset=\"?([^\";\\s]+)", RegexOption.IGNORE_CASE).find(type)?.groupValues?.get(1)?.let { runCatching { charset(it) }.getOrNull() } ?: Charsets.UTF_8
    val b = when (head["content-transfer-encoding"]?.lowercase()) {
      "base64" -> runCatching { Base64.getMimeDecoder().decode(content) }.getOrDefault(ByteArray(0))
      "quoted-printable" -> quotedPrintable(content)
      else -> content.toByteArray(Charsets.ISO_8859_1)
    }
    return String(b, charset)
  }

  private fun quotedPrintable(s: String): ByteArray {
    val t = s.replace(Regex("=[ \t]*\r?\n"), "")
    val o = ByteArrayOutputStream()
    var i = 0
    while (i < t.length) {
      val hex = if (t[i] == '=' && i + 2 < t.length) t.substring(i + 1, i + 3).toIntOrNull(16) else null
      if (hex != null) { o.write(hex); i += 3 } else { o.write(t[i].code); i++ }
    }
    return o.toByteArray()
  }

  private fun words(s: String): String {
    val t = s.replace(Regex("(?is)<head\\b.*?</head>|<style\\b.*?</style>|<script\\b.*?</script>|<!--.*?-->"), " ").replace(Regex("(?s)<[^>]*>"), " ")
      .replace(Regex("&#(\\d{1,6});")) { m -> m.groupValues[1].toInt().takeIf(Character::isValidCodePoint)?.let { String(Character.toChars(it)) } ?: " " }
      .replace("&nbsp;", " ").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&")
      .replace(Regex("[\\s\\u00a0]+"), " ").trim()
    // What follows is the same notice in every email.
    return t.substringBefore("Thank you for banking").trim().take(2000)
  }
}
