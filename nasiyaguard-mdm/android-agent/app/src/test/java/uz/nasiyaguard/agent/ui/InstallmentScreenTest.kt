package uz.nasiyaguard.agent.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.nasiyaguard.agent.data.model.Installment
import uz.nasiyaguard.agent.data.model.ScheduledPayment
import uz.nasiyaguard.agent.util.formatDay
import java.time.LocalDate

class InstallmentScreenTest {
    private fun entry(due: String, amount: Long, status: String = "PENDING") = ScheduledPayment(due, amount, status, null)

    private fun installment(remaining: Long, vararg schedule: ScheduledPayment) =
        Installment("Phone", "Store", "+998", null, "2026-12-28T07:00:00.000Z", 600, 100, 500, 500 - remaining, remaining, schedule.toList())

    @Test
    fun `the next payment is the oldest unpaid one and never more than the debt`() {
        val paid = entry("2027-01-20T07:00:00.000Z", 250, "PAID")
        val open = entry("2027-02-20T07:00:00.000Z", 250)
        assertEquals(200L, installment(200, paid, open).nextPayment()?.amount)
        assertEquals(open, installment(400, paid, open).nextPayment())
        assertNull(installment(0, paid, open).nextPayment())
    }

    @Test
    fun `a payment is overdue only after its Tashkent day has ended`() {
        val due = entry("2027-01-20T07:00:00.000Z", 250)
        assertFalse(due.isOverdue(LocalDate.of(2027, 1, 20)))
        assertTrue(due.isOverdue(LocalDate.of(2027, 1, 21)))
        assertFalse(due.copy(status = "PAID").isOverdue(LocalDate.of(2027, 1, 21)))
        assertEquals("21.01.2027", formatDay("2027-01-20T20:00:00.000Z"))
    }
}
