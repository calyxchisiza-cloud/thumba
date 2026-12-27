package mw.thumba.money

import java.io.PipedInputStream
import java.io.PipedOutputStream
import java.util.Base64
import kotlin.concurrent.thread
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MailTest {
  private val html = "<!DOCTYPE html>\r\n<html><head><style>td { color: red }</style><title>Transaction Alert - 1000000001</title></head><body><td>National Bank of Malawi</td><strong>Account Credit Notification - 1000000001</strong>" +
    "<td>We advise that your account number 1000000001 has been credited  with MWK8,000.00 on 20260305.</td><td>Description: Electronic Transfer 123456.0305101500.26064aBcDeF.2.70.</td><td>Reference: FT26064AB12C\\BNK.</td>" +
    "<td>Current Balance: 6,700.40.</td><td>Available&nbsp;Balance: 4,700.40.</td><td>Thank you for banking with us.</td><td>All replies: call center</td></body></html>"
  private val head = "From: Mo626ice Alerts <mo626alerts@natbankmw.com>\r\nSubject: Account Credit\r\n Notification\r\n"

  private fun check(raw: String) = with(Reader.read(Mime.text(raw))!!) {
    assertTrue(incoming); assertEquals(800_000L, amount); assertEquals(470_040L, balance); assertEquals("FT26064AB12C", ref)
    assertEquals("Electronic transfer", party); assertEquals("The owner decides what these are", "", label)
  }

  @Test fun plainHtml() = check(head + "Content-Type: text/html; charset=us-ascii\r\nContent-Transfer-Encoding: 7bit\r\n\r\n" + html)
  @Test fun base64() = check(head + "Content-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" + Base64.getMimeEncoder().encodeToString(html.toByteArray()))
  @Test fun quotedPrintable() = check(head + "Content-Type: text/html; charset=\"UTF-8\"\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n" + html.replace("=", "=3D").replace("8,000", "8,=\r\n000"))
  @Test fun multipart() = check(head + "Content-Type: multipart/mixed;\r\n boundary=\"--=_x1\"\r\n\r\n----=_x1\r\nContent-Type: text/html\r\n\r\n" + html + "\r\n----=_x1--\r\n")

  @Test fun senderIsTheRealAddress() {
    assertEquals("mo626alerts@natbankmw.com", Mime.from(head + "\r\nx"))
    assertEquals("thief@example.com", Mime.from("From: \"mo626alerts@natbankmw.com\" <thief@example.com>\r\n\r\nx"))
  }

  /** A pretend Gmail, answering the way IMAP does. */
  private fun server(answers: (String) -> String): Pair<Imap, List<String>> {
    val toApp = PipedOutputStream(); val fromServer = PipedInputStream(toApp, 65536)
    val toServer = PipedOutputStream(); val fromApp = PipedInputStream(toServer, 65536)
    val seen = java.util.Collections.synchronizedList(ArrayList<String>())
    toApp.write("* OK Gimap ready\r\n".toByteArray()); toApp.flush()
    thread(isDaemon = true) {
      fromApp.bufferedReader().forEachLine { l -> seen += l.substringAfter(' '); val tag = l.substringBefore(' '); toApp.write(answers(l.substringAfter(' ')).replace("TAG", tag).toByteArray(Charsets.ISO_8859_1)); toApp.flush() }
    }
    return Imap(fromServer, toServer) to seen
  }

  @Test fun readsTheMailboxWithoutChangingIt() {
    val mail = head + "Content-Type: text/html\r\n\r\n" + html
    val (box, seen) = server { c ->
      when {
        c.startsWith("LIST") -> "* LIST (\\HasNoChildren) \"/\" \"INBOX\"\r\n* LIST (\\All \\HasNoChildren) \"/\" \"[Gmail]/Tous les messages\"\r\nTAG OK\r\n"
        c.startsWith("EXAMINE") -> "* 9 EXISTS\r\n* OK [UIDVALIDITY 7] UIDs valid.\r\nTAG OK [READ-ONLY]\r\n"
        c.startsWith("UID SEARCH") -> "* SEARCH 40 12 41\r\nTAG OK\r\n"
        c.startsWith("UID FETCH") -> "* 1 FETCH (UID 41 INTERNALDATE \" 5-Mar-2026 10:15:00 +0000\" BODY[] {${mail.length}}\r\n$mail)\r\n* 2 FETCH (UID 42 INTERNALDATE \" 6-Mar-2026 09:00:00 +0200\" BODY[] {${mail.length}}\r\n$mail)\r\nTAG OK\r\n"
        else -> "TAG OK\r\n"
      }
    }
    box.login("me@gmail.com", "a\"b\\c"); box.open()
    assertEquals(7L, box.validity)
    assertEquals(listOf(40L, 41L), box.find("mo626alerts@natbankmw.com", 12))
    val l = box.read(listOf(41, 42))
    assertEquals(2, l.size); assertEquals(41L, l[0].uid); assertEquals(1_772_705_700_000L, l[0].at); assertEquals(800_000L, Reader.read(l[1].text)!!.amount)
    box.close()
    assertEquals("LOGIN \"me@gmail.com\" \"a\\\"b\\\\c\"", seen[0])
    assertEquals("EXAMINE \"[Gmail]/Tous les messages\"", seen[2])
    assertFalse(seen.any { it.contains("SELECT") || it.contains("STORE") || it.contains("BODY[") })
  }

  @Test fun aWrongPasswordIsNamed() {
    val (box, _) = server { "TAG NO [AUTHENTICATIONFAILED] Invalid credentials (Failure)\r\n" }
    assertTrue(runCatching { box.login("me@gmail.com", "x") }.exceptionOrNull() is MailRefused)
  }
}
