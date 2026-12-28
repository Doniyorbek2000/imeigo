package uz.nasiyaguard.agent.util

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Due days are Tashkent days, whatever time zone the phone is set to. */
val TASHKENT: ZoneId = ZoneId.of("Asia/Tashkent")

private val DAY = DateTimeFormatter.ofPattern("dd.MM.yyyy")
private val DAY_TIME = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm")

fun isoToDay(iso: String): LocalDate = Instant.parse(iso).atZone(TASHKENT).toLocalDate()

/** "2027-01-20T07:00:00.000Z" -> "20.01.2027" */
fun formatDay(iso: String): String = isoToDay(iso).format(DAY)

fun formatDateTime(epochMs: Long): String = Instant.ofEpochMilli(epochMs).atZone(TASHKENT).format(DAY_TIME)
