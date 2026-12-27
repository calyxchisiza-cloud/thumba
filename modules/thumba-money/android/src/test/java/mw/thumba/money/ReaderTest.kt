package mw.thumba.money

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Tests named after a provider use its real wording and spacing with every name, number and amount changed. The rest are made up from common styles. */
class ReaderTest {
  private fun read(s: String) = Reader.read(s)!!

  @Test fun sent() = with(read("Airtel Money: You have sent MWK 10,000 to JOHN DOE (0991234567) on 15/12/2024 at 2:30 PM. Your new balance is MWK 45,000. Transaction ID: AIR123456789. Charges: MWK 100.")) {
    assertEquals(1_000_000L, amount); assertFalse(incoming); assertEquals("John Doe", party)
    assertEquals(10_000L, fee); assertEquals(4_500_000L, balance); assertEquals("AIR123456789", ref); assertEquals("sent", type)
  }

  @Test fun received() = with(read("You have received MK50,000.00 from JANE SMITH 0887654321 on 15/12/2026. New balance: MK62,300.50. Trans ID: PP241215.1430.A12345")) {
    assertEquals(5_000_000L, amount); assertTrue(incoming); assertEquals("Jane Smith", party); assertEquals(6_230_050L, balance); assertEquals("PP241215.1430.A12345", ref)
  }

  @Test fun feeWithoutCurrency() = with(read("Trans. ID: CI261212.0911.B00012. You have sent MK 8000 to GRACE BANDA. Fee: 120.00. Bal: MK 31,880.00")) {
    assertEquals(800_000L, amount); assertEquals(12_000L, fee); assertEquals(3_188_000L, balance); assertEquals("Grace Banda", party); assertEquals("CI261212.0911.B00012", ref)
  }

  @Test fun withdrawal() = with(read("Withdrawn MK20,000 from agent 123456 CHIKONDI SHOP. Charge MK650. Balance MK4,350.")) {
    assertEquals("withdrawal", type); assertFalse(incoming); assertEquals(2_000_000L, amount); assertEquals(65_000L, fee); assertEquals(435_000L, balance)
  }

  @Test fun bankDebit() = with(read("Dear Customer, your account ***4521 has been debited with MWK 35,000.00 at SHOPRITE LILONGWE on 12-Dec-2026. Available balance: MWK 210,455.20")) {
    assertFalse(incoming); assertEquals(3_500_000L, amount); assertEquals("Shoprite Lilongwe", party); assertEquals(21_045_520L, balance)
  }

  @Test fun bankCredit() = with(read("Your A/C XX4521 has been credited with MWK450,000.00 by ACME LTD on 25/12/2026. Avail Bal MWK 512,000.00. Ref FT26359ABCDE")) {
    assertTrue(incoming); assertEquals(45_000_000L, amount); assertEquals(51_200_000L, balance); assertEquals("FT26359ABCDE", ref)
  }

  @Test fun amountBeforeCurrency() = with(read("Payment of 12,500.00 MWK to ESCOM was successful. Balance 3,000.00 MWK")) {
    assertEquals(1_250_000L, amount); assertEquals("payment", type); assertEquals(300_000L, balance); assertEquals("Escom", party)
  }

  @Test fun airtime() = with(read("You have bought airtime worth K1,500 for 0999123456. Balance: K9,200")) {
    assertEquals("airtime", type); assertEquals(150_000L, amount); assertEquals("Airtime", party)
  }

  @Test fun reversal() = with(read("Your payment of MK5,000 to JOHN PHIRI has been reversed. Balance MK15,000")) {
    assertTrue(incoming); assertEquals("refund", type)
  }

  @Test fun ignoresWhatIsNotAPayment() {
    for (s in listOf(
      "Your OTP is 483920. Never share it. Amount MK5,000 to be paid",
      "Transaction failed. You have insufficient funds to send MK10,000.",
      "Send money today and stand a chance to win MK1,000,000!",
      "You qualify for a loan of MK50,000. Dial *211# to be paid instantly",
      "Your bill of MK24,000 is due on Friday. Pay with Mpamba",
      "Hi, are we still meeting at 14:30?",
      "Your balance is MK12,000",
    )) assertNull(s, Reader.read(s))
  }

  @Test fun neverTrustsOrdinaryNumbers() {
    assertNull(Providers.forSender("+265991234567"))
    assertNull(Providers.forSender("0887 654 321"))
    assertEquals("airtel", Providers.forSender("AirtelMoney")?.id)
    assertEquals("mpamba", Providers.forSender("TNM Mpamba")?.id)
    assertEquals("nbm", Providers.forSender("NBM")?.id)
    assertNull(Providers.forSender("CDHSHOES"))
    assertNotNull(Providers.forText("National Bank of Malawi alerts"))
  }

  private fun nbmEmail(side: String, amount: String, why: String, day: String = "2026-03-18") =
    "Transaction Alert - 1000000001 | National Bank of Malawi | *Account $side Notification - 1000000001* | Dear *MR MR JOHN DOE*, | We advise that your account number 1000000001 has been ${side.lowercase()}ed  with MWK$amount on $day. | Description: $why. | Reference: FT26077AB12C\\BNK. | Current Balance: 9,400.50. | Available Balance: 7,400.50. | Cleared Balance: 54,400.50. | Thank you for banking with us."

  @Test fun nbmEmailCredit() = with(read(nbmEmail("Credit", "60,000.00", "Funds Transfer by Mo626 From: MR PETER GRANT BANDA Phone: +265991234567 rent. ", "20260318"))) {
    assertTrue(incoming); assertEquals(6_000_000L, amount); assertEquals("Peter Grant Banda", party); assertEquals("rent", note)
    assertEquals(740_050L, balance); assertEquals("FT26077AB12C", ref); assertEquals("received", type); assertEquals(0L, fee)
  }

  @Test fun nbmEmailDebits() {
    with(read(nbmEmail("Debit", "45,000.00", "Funds Transfer by Mo626 chisomo."))) { assertFalse(incoming); assertEquals("Chisomo", party); assertEquals("sent", type) }
    with(read(nbmEmail("Debit", "12,345.67", "VISANET PURCHASE Netflix.com"))) { assertEquals("Netflix.com", party); assertEquals("payment", type); assertEquals(1_234_567L, amount) }
    assertEquals("Facebook", read(nbmEmail("Debit", "2,900.00", "VISANET PURCHASE FACEBK AB12CDE345")).party)
    with(read(nbmEmail("Debit", "31,000.00", "Agent Cash Withdrawal Transfer to Agent 1234"))) { assertEquals("Agent 1234", party); assertEquals("withdrawal", type) }
    assertEquals("Electronic transfer", read(nbmEmail("Credit", "5,000.00", "Electronic Transfer 123456.0318101500.26077aBcDeF.2.70")).party)
    assertEquals("Bank transfer", read(nbmEmail("Debit", "5,000.00", "Funds Transfer by Mo626")).party)
  }

  /** A notification shows only the start of the email. */
  @Test fun nbmEmailNotification() {
    with(read("Account Debit Notification\nNational Bank of Malawi Account Debit Notification - 1000000001 Dear MR MR JOHN DOE, We advise that your account number 1000000001 has been debited with MWK1,750.00 on 2026-03-20. Description:")) {
      assertFalse(incoming); assertEquals(175_000L, amount); assertNull(balance)
    }
    assertEquals("nbm", Providers.forText("Mo626ice Alerts")?.id)
  }

  @Test fun nbmSms() {
    assertEquals("nbm", Providers.forSender("626626")?.id)
    with(read("MR DOE, Acc: 1000000001 got a txn of MWK21,500.00DR Date/Time: 14/03/26 10:05 Desc: Mobile Money Transfer to 0991234567 Ref: FT262641ABCD\\BNK")) {
      assertFalse(incoming); assertEquals(2_150_000L, amount); assertEquals("0991234567", party); assertEquals("FT262641ABCD", ref); assertNull(balance)
    }
    with(read("Acc: 1000000001 got a txn of: MWK15,500.00CR FromAcct: JANE PHIRI Date/Time: 14/03/26 09:15 Desc: gift Ref: FT262642ABCD\\BNK")) {
      assertTrue(incoming); assertEquals("Jane Phiri", party); assertEquals("gift", note)
    }
    with(read("Acc: 1000000001 got a Funds Transfer by Mo626of MWK3,300.00DR To Acct: 1000000002 Date/Time: 12/03/26 09:10 Desc: lunch. Ref: FT262643ABCD\\BNK Thanks NBM Mo626 @ 16")) {
      assertFalse(incoming); assertEquals(330_000L, amount); assertEquals("Account 1000000002", party); assertEquals("lunch", note)
    }
  }

  @Test fun airtelReal() {
    with(read("PP260311.1830.AB1149. Received MWK250 from JANE PHIRI 0991234567 on 11/03/26 06:30 PM.Bal: MK 1310.0.")) {
      assertTrue(incoming); assertEquals(25_000L, amount); assertEquals("Jane Phiri", party); assertEquals(131_000L, balance); assertEquals("PP260311.1830.AB1149", ref)
    }
    with(read("PP260311.1830.AB1150. Received MWK3000 and MWK150 withdrawal fee from JANE PHIRI 0981234567 on 11/03/26 06:30 PM.Bal: MK 7420.0.")) {
      assertTrue(incoming); assertEquals(315_000L, amount); assertEquals(0L, fee)
    }
    with(read("PP260310.1415.AB1151. Sent MWK650to 0981234567, PETER BANDA on 10/03/26 02:15 PM Fee: MK15, Levy: MK0.0. Bal: MK82.0.")) {
      assertFalse(incoming); assertEquals(65_000L, amount); assertEquals("Peter Banda", party); assertEquals(1_500L, fee); assertEquals(8_200L, balance)
    }
    with(read("MWK6,300 sent: 123456 PETER BANDA on 11/03/26 03:20 PM Fee: MWK350, Levy: MK0.0. Bal: MWK712.0 TID:CO260311.1520.123456.")) {
      assertEquals("withdrawal", type); assertFalse(incoming); assertEquals("Peter Banda, agent 123456", party); assertEquals(35_000L, fee); assertEquals(71_200L, balance)
    }
    with(read("JANEPHIRI has deposited MK 4,500 to your account on 12/03/26 08:45 AM.Bal: MK 4720.0. TID CI260312.0845.AB1152.")) {
      assertTrue(incoming); assertEquals("deposit", type); assertEquals("Janephiri", party)
    }
    with(read("BW260311.1610.123456. You have received MK 21,500 from NATIONAL BANK on 11/03/26 04:10 PM. Ref FT262641ABCD Bal: MK 21730.0.")) {
      assertTrue(incoming); assertEquals("National Bank", party); assertEquals("FT262641ABCD", ref)
    }
    with(read("Bundle of MK 1,500 purchased for your line on 11/03/26 02:00 PM. Fee: MK 0. Bal: MK 90.0. TID:BS260311.1400.AB1234.")) {
      assertFalse(incoming); assertEquals("airtime", label); assertEquals(150_000L, amount)
    }
    with(read("RS260311.1400.AB1235. Airtime top up for your number 991234567 of MK 850 is successful. Bal: MK 2740.0.")) {
      assertFalse(incoming); assertEquals("airtime", type); assertEquals(85_000L, amount)
    }
    assertNull(Reader.read("Your transaction has failed. Your Airtel Money balance is MK 5000.0. TID AB260311.1400.AB1236"))
  }

  @Test fun aReferenceIsNotAnAmount() = with(read("PP260313.0750.K12345. Received MWK900 from JANE PHIRI 0991234567 on 13/03/26 07:50 AM.Bal: MK 1320.0.")) {
    assertEquals(90_000L, amount); assertEquals("PP260313.0750.K12345", ref)
  }

  @Test fun loansAndBetting() {
    with(read("You have been debited MWK 75 towards KUTCHOVA Loans. Levy Fee: MWK 0.0. Bal: MWK 0.0. TID: AS260312.1700.AB1153")) {
      assertFalse(incoming); assertEquals("loanpaid", label); assertEquals("Kutchova Loans", party); assertEquals(7_500L, amount); assertEquals(0L, balance)
    }
    assertEquals("borrowed", read("PP260901.1000.AB1000. You have received MK 5,000 from KUTCHOVA on 01/09/26 10:00 AM. Bal: MK 5120.0.").label)
    with(read("PP260901.1000.AB1001. You have received MK 5,000 from PREMIER BET on 01/09/26 10:00 AM. Bal: MK 5120.0.")) { assertTrue(incoming); assertEquals("betting", label) }
  }

  @Test fun owedToALender() {
    val o = Reader.owed("KUTCHOVA", "Your loan is extended for 30 days, extension fee applied 250.0. Please repay MWK 4350 by 15/04/26. Dial *211# to pay. Kutchova Loans.")!!
    assertEquals(435_000L, o.amount); assertEquals("Kutchova", o.lender); assertNotNull(o.due)
    val debit = "Amount of MWK 75.0 has been debited. Pay amount MWK 4275.0 by 15/4/26 to avoid any penalties. Dial *211# to pay. Kutchova Loans."
    assertEquals(427_500L, Reader.owed("KUTCHOVA", debit)!!.amount)
    assertNull("Airtel already told us about this debit", Reader.read(debit))
    assertNull(Reader.owed("KUTCHOVA", "Please pay your outstanding loan today to avoid paying the extension fee. Dial *211# to repay."))
    assertNull(Reader.owed("AirtelMoney", debit))
  }

  @Test fun airtimeFromSomeoneIsNotMoney() {
    for (s in listOf(
      "You have received airtime topup from JANE PHIRI Amount: MWK1500.00 FDH mobile banking :)",
      "1234567 - JOHN DOE has recharged your TNM account with 1,200.00MWK on 05/03/2026 12:10:20. Ref: DAB03ABCDE0.",
      "You received 800.00MWK of Top up from 265881234567 - JANE PHIRI on 07/03/2026 13:20:30 DAC63ABCDEF.",
      "The 881234567 subscriber transferred MK 450.00 to you.",
      "You have received a gift of ChezaFaya K1,700 from 265981234567 valid till 02-04-2026 10:00 hrs.",
      "Msg:207:Transaction number R260309.1000.123456 to recharge 900 MWK from Airtel is successful.Your new balance is 900 MWK.",
    )) assertNull(s, Reader.read(s))
  }

  @Test fun dayInTheText() {
    fun at(y: Int, m: Int, d: Int, h: Int, min: Int) = java.util.GregorianCalendar(y, m - 1, d, h, min).timeInMillis
    val now = at(2026, 12, 27, 9, 0)
    assertEquals(at(2026, 3, 18, 12, 0), Reader.dayIn(nbmEmail("Debit", "5.00", "x"), now))
    assertEquals(at(2026, 3, 18, 12, 0), Reader.dayIn(nbmEmail("Credit", "5.00", "x", "20260318"), now))
    assertEquals(at(2026, 3, 11, 18, 30), Reader.dayIn("on 11/03/26 06:30 PM.Bal", now))
    assertEquals("The bank wrote a day that has not come", now, Reader.dayIn(nbmEmail("Credit", "5.00", "x", "2026-12-29"), now))
    assertNull(Reader.dayIn("Withdrawn MK20,000 from agent 123456", now))
  }

  @Test fun exactTambala() {
    assertEquals(123_456_789L, Reader.toTambala("1,234,567.89")); assertEquals(50L, Reader.toTambala("0.5"))
  }
}
