package io.tlon.messagelist

import org.json.JSONArray
import org.json.JSONObject

// org.json's own `opt` readers answer "null" and NaN for a missing field.

internal fun JSONObject.text(name: String): String? = if (isNull(name)) null else getString(name)

internal fun JSONObject.number(name: String): Double? = if (isNull(name)) null else getDouble(name)

internal fun JSONObject.flag(name: String): Boolean = optBoolean(name)

internal fun JSONObject.objects(name: String): List<JSONObject> = optJSONArray(name)?.objects() ?: emptyList()

internal fun JSONArray.objects(): List<JSONObject> = List(length()) { getJSONObject(it) }

internal fun JSONArray.texts(): List<String?> = List(length()) { if (isNull(it)) null else getString(it) }

internal fun JSONArray.numbers(): List<Double> = List(length()) { getDouble(it) }
