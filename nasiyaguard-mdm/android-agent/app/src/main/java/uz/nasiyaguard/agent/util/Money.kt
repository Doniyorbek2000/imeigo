package uz.nasiyaguard.agent.util

/** 1250000 -> "1 250 000 so'm" */
fun formatSum(amount: Long): String =
    "%,d".format(java.util.Locale.ROOT, amount).replace(',', ' ') + " so'm"
