package mw.thumba.money

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.net.InetSocketAddress
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory

/**
 * Optional. Reads bank alerts from the owner's Gmail, straight from this phone to Google.
 * Only emails from the banks' own addresses are ever fetched. This is the only code in Thumba that goes online.
 */
object Mailbox {
  private const val HOST = "imap.gmail.com"

  fun connected(store: Store) = store.prefs.contains("mailKey")

  /** Checks the password before keeping it. */
  @Synchronized
  fun connect(context: Context, address: String, password: String): Int {
    val store = Store.get(context)
    session(address, password) { }
    store.prefs.edit().putString("mailUser", address).putString("mailKey", lock(password)).remove("mailUid").remove("mailBox").remove("mailProblem").commit()
    return read(context)
  }

  fun disconnect(store: Store) {
    store.prefs.edit().remove("mailUser").remove("mailKey").remove("mailUid").remove("mailBox").remove("mailProblem").remove("mailAt").commit()
    runCatching { KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry("mail") }
  }

  /** Adds what is new since last time. Returns how many payments were added. */
  @Synchronized
  fun read(context: Context): Int {
    val store = Store.get(context)
    val user = store.prefs.getString("mailUser", null) ?: return 0
    val password = store.prefs.getString("mailKey", null)?.let { runCatching { open(it) }.getOrNull() }
    if (password == null) { store.prefs.edit().putString("mailProblem", "password").commit(); return 0 }
    var added = 0
    try {
      session(user, password) { box ->
        val last = if (store.prefs.getLong("mailBox", -1) == box.validity) store.prefs.getLong("mailUid", 0) else 0
        val found = Providers.all.flatMap { p -> p.emails.flatMap { address -> box.find(address, last).map { it to p } } }.sortedBy { it.first }
        for (part in found.chunked(20)) {
          val whose = part.toMap()
          for (l in box.read(part.map { it.first }).sortedBy { it.uid }) {
            val p = whose[l.uid] ?: continue
            // The search also matches look-alike senders, so check the exact address.
            if (l.from !in p.emails) continue
            val r = Reader.read(l.text) ?: continue
            val account = store.accountFor(p)
            if (System.currentTimeMillis() - l.at < 3_600_000) { if (Collect.arrived(context, account, l.at, r, "email", l.text)) added++ }
            else if (store.add(account, l.at, r, "email", l.text) != null) added++
          }
          store.prefs.edit().putLong("mailBox", box.validity).putLong("mailUid", part.last().first).commit()
        }
      }
      store.pairTransfers()
      store.prefs.edit().putLong("mailAt", System.currentTimeMillis()).remove("mailProblem").commit()
    } catch (e: MailRefused) {
      store.prefs.edit().putString("mailProblem", "password").commit()
      throw e
    } finally { if (added > 0) ThumbaMoneyModule.changed() }
    return added
  }

  private fun session(user: String, password: String, work: (Imap) -> Unit) {
    val socket = SSLSocketFactory.getDefault().createSocket() as SSLSocket
    socket.use { s ->
      s.soTimeout = 30_000
      s.connect(InetSocketAddress(HOST, 993), 15_000)
      // Without this, Java accepts a valid certificate that belongs to somebody else.
      s.sslParameters = s.sslParameters.apply { endpointIdentificationAlgorithm = "HTTPS"; serverNames = listOf(javax.net.ssl.SNIHostName(HOST)) }
      s.startHandshake()
      val box = Imap(s.inputStream, s.outputStream)
      box.login(user, password)
      box.open()
      work(box)
      box.close()
    }
  }

  /** The key never leaves Android's secure key store, so the saved text is useless anywhere else. */
  private fun key(): SecretKey {
    val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (ks.getKey("mail", null) as? SecretKey)?.let { return it }
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
      init(KeyGenParameterSpec.Builder("mail", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
    }.generateKey()
  }

  private fun lock(s: String): String {
    val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
    return Base64.encodeToString(c.iv + c.doFinal(s.toByteArray()), Base64.NO_WRAP)
  }

  private fun open(s: String): String {
    val b = Base64.decode(s, Base64.NO_WRAP)
    return String(Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, b, 0, 12)) }.doFinal(b, 12, b.size - 12))
  }
}
