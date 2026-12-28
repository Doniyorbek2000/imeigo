package uz.nasiyaguard.agent.ui

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.annotation.ColorRes
import androidx.core.content.ContextCompat
import com.google.android.material.snackbar.Snackbar
import uz.nasiyaguard.agent.R
import uz.nasiyaguard.agent.data.model.Installment
import uz.nasiyaguard.agent.data.model.ScheduledPayment
import uz.nasiyaguard.agent.databinding.ActivityMainBinding
import uz.nasiyaguard.agent.databinding.ItemInfoRowBinding
import uz.nasiyaguard.agent.util.TASHKENT
import uz.nasiyaguard.agent.util.formatDay
import uz.nasiyaguard.agent.util.formatSum
import uz.nasiyaguard.agent.util.isoToDay
import java.time.LocalDate

fun dialIntent(phone: String) =
    Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", phone.replace(" ", ""), null))

val ScheduledPayment.isPaid: Boolean get() = status == "PAID"

/** Decided on the phone: the stored answer may be days old when there is no internet. */
fun ScheduledPayment.isOverdue(today: LocalDate): Boolean = !isPaid && isoToDay(dueDate).isBefore(today)

/** The oldest unpaid entry; never more than the debt left. */
fun Installment.nextPayment(): ScheduledPayment? =
    if (remaining <= 0) null else schedule.firstOrNull { !it.isPaid }?.let { it.copy(amount = minOf(it.amount, remaining)) }

/** "Mening nasiyam": what was bought, what is paid and what is left. Hidden until the server has sent it. */
fun ActivityMainBinding.showInstallment(it: Installment?) {
    val visibility = if (it == null) View.GONE else View.VISIBLE
    cardInstallment.visibility = visibility
    tvStoreName.text = it?.storeName?.ifBlank { null } ?: root.context.getString(R.string.app_name)
    cardSchedule.visibility = if (it == null || it.schedule.isEmpty()) View.GONE else View.VISIBLE
    btnCallStoreMain.visibility = if (it?.storePhone.isNullOrBlank()) View.GONE else View.VISIBLE
    if (it == null) return

    val context = root.context
    val today = LocalDate.now(TASHKENT)
    tvModel.text = it.model
    tvRemaining.text = formatSum(it.remaining)
    progressPaid.max = 100
    progressPaid.progress = if (it.totalDebt > 0) (it.paidAmount * 100 / it.totalDebt).toInt() else 100

    listTerms.removeAllViews()
    it.nextPayment()?.let { next ->
        val isLate = next.isOverdue(today)
        listTerms.addRow(
            context.getString(if (isLate) R.string.installment_overdue else R.string.installment_next, formatDay(next.dueDate)),
            formatSum(next.amount),
            if (isLate) R.color.md_theme_error else R.color.md_theme_primary
        )
    }
    listTerms.addRow(context.getString(R.string.installment_paid), formatSum(it.paidAmount))
    listTerms.addRow(context.getString(R.string.installment_debt), formatSum(it.totalDebt))
    listTerms.addRow(context.getString(R.string.installment_down_payment), formatSum(it.downPayment))
    listTerms.addRow(context.getString(R.string.installment_price), formatSum(it.price))
    listTerms.addRow(context.getString(R.string.installment_sold_at), formatDay(it.soldAt))

    listSchedule.removeAllViews()
    it.schedule.forEach { payment ->
        val (note, color) = when {
            payment.isPaid -> (payment.paidAt?.let { at -> context.getString(R.string.schedule_paid_on, formatDay(at)) }
                ?: context.getString(R.string.schedule_paid)) to R.color.md_theme_primary
            payment.isOverdue(today) -> context.getString(R.string.schedule_overdue) to R.color.md_theme_error
            else -> context.getString(R.string.schedule_waiting) to R.color.md_theme_onSurfaceVariant
        }
        listSchedule.addRow(formatDay(payment.dueDate) + "\n" + note, formatSum(payment.amount), color)
    }

    btnCallStoreMain.setOnClickListener { button ->
        try {
            context.startActivity(dialIntent(it.storePhone))
        } catch (e: ActivityNotFoundException) { // a tablet without a dialer
            Snackbar.make(button, it.storePhone, Snackbar.LENGTH_LONG).show()
        }
    }
}

private fun ViewGroup.addRow(label: String, value: String, @ColorRes color: Int = R.color.md_theme_onSurface) {
    val row = ItemInfoRowBinding.inflate(LayoutInflater.from(context), this, true)
    row.tvLabel.text = label
    row.tvValue.text = value
    row.tvValue.setTextColor(ContextCompat.getColor(context, color))
}
