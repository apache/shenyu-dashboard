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

import {
  getBrowserLocale,
  getLocale,
  getStoredLocale,
  setStoredLocale,
} from "./localePreference";

function setBrowserLanguage(value) {
  Object.defineProperty(window.navigator, "language", {
    value,
    configurable: true,
  });
}

afterEach(() => {
  window.localStorage.removeItem("shenyu-dashboard.locale");
  window.sessionStorage.removeItem("locale");
  delete window.navigator.language;
});

it("maps the browser language to a dashboard locale", () => {
  setBrowserLanguage("zh-TW");
  expect(getBrowserLocale()).toBe("zh-CN");
  setBrowserLanguage("fr-FR");
  expect(getBrowserLocale()).toBe("en-US");
});

it("follows the browser language until a choice is stored, without storing it", () => {
  setBrowserLanguage("zh-CN");
  expect(getLocale()).toBe("zh-CN");
  expect(getStoredLocale()).toBeNull();
  setBrowserLanguage("en-GB");
  expect(getLocale()).toBe("en-US");
});

it("prefers the stored choice over the browser language", () => {
  setBrowserLanguage("zh-CN");
  setStoredLocale("en-US");
  expect(window.localStorage.getItem("shenyu-dashboard.locale")).toBe("en-US");
  expect(getLocale()).toBe("en-US");
});

it("ignores a stored value the dashboard has no dictionary for", () => {
  setBrowserLanguage("zh-CN");
  window.localStorage.setItem("shenyu-dashboard.locale", "en");
  expect(getStoredLocale()).toBeNull();
  expect(getLocale()).toBe("zh-CN");
});

it("is not affected by another app's plain locale key in localStorage", () => {
  setBrowserLanguage("zh-CN");
  window.localStorage.setItem("locale", "en");
  expect(getLocale()).toBe("zh-CN");
  window.localStorage.removeItem("locale");
});

it("keeps the choice an open tab made before the upgrade", () => {
  setBrowserLanguage("zh-CN");
  window.sessionStorage.setItem("locale", "en-US");
  expect(getLocale()).toBe("en-US");
  expect(getStoredLocale()).toBeNull();
});

it("ignores an unsupported legacy session value", () => {
  setBrowserLanguage("zh-CN");
  window.sessionStorage.setItem("locale", "fr");
  expect(getLocale()).toBe("zh-CN");
});

it("prefers the stored choice over a legacy session value", () => {
  setBrowserLanguage("fr-FR");
  window.sessionStorage.setItem("locale", "zh-CN");
  setStoredLocale("en-US");
  expect(getLocale()).toBe("en-US");
});
