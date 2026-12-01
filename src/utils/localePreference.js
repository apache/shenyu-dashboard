/*
 * Licensed to the Apache Software Foundation (ASF) under one or more
 * contributor license agreements.  See the NOTICE file distributed with
 * this work for additional information regarding copyright ownership.
 * The ASF licenses this file to You under the Apache License, Version 2.0
 * (the "License"); you may not use this file except in compliance with
 * the License.  You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// A key of our own: localStorage is shared by every app on the same origin,
// which may keep an unrelated "locale" value (such as "en") of its own.
const LOCALE_KEY = "shenyu-dashboard.locale";
// Older versions kept the choice, and the inferred default, in sessionStorage.
const LEGACY_LOCALE_KEY = "locale";
const SUPPORTED_LOCALES = ["en-US", "zh-CN"];

function isSupported(locale) {
  return SUPPORTED_LOCALES.includes(locale);
}

/** The language the user picked in the language switcher, if any. */
export function getStoredLocale() {
  try {
    const locale = window.localStorage.getItem(LOCALE_KEY);
    return isSupported(locale) ? locale : null;
  } catch (e) {
    return null;
  }
}

/** Remember an explicit choice from the language switcher. */
export function setStoredLocale(locale) {
  try {
    window.localStorage.setItem(LOCALE_KEY, locale);
  } catch (e) {
    // Storage can be unavailable (e.g. blocked); the choice then lasts for this page only.
  }
}

/** The dashboard locale that matches the browser language. */
export function getBrowserLocale() {
  const browserLanguage = window.navigator.language || "";
  return browserLanguage.startsWith("zh") ? "zh-CN" : "en-US";
}

/**
 * The locale an already open tab was using before this version: sessionStorage
 * only lives as long as the tab, so it is read but never migrated. Old versions
 * also stored the inferred default there, which is the same as the browser
 * locale, so reading it changes nothing in that case.
 */
function getLegacySessionLocale() {
  try {
    const locale = window.sessionStorage.getItem(LEGACY_LOCALE_KEY);
    return isSupported(locale) ? locale : null;
  } catch (e) {
    return null;
  }
}

/**
 * The locale to show: the user's explicit choice, then the choice an open tab
 * made before the upgrade, otherwise the browser language. The browser
 * fallback is never stored, so the dashboard keeps following the browser until
 * the user picks a language.
 */
export function getLocale() {
  return getStoredLocale() || getLegacySessionLocale() || getBrowserLocale();
}
