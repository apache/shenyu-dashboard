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

import intl from "react-intl-universal";
import locales from "./locales";
import { getCurrentLocale, getIntlContent, initIntl } from "./IntlUtils";

jest.mock("react-intl-universal", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    init: jest.fn(),
  },
}));
jest.mock("./locales", () => ({
  __esModule: true,
  default: { "en-US": { KEY: "value" } },
}));

it("initializes the locale bundle for the requested language", () => {
  initIntl("zh-CN");

  const options = intl.init.mock.calls[0][0];
  expect(options.currentLocale).toBe("zh-CN");
  expect(options.locales).toBe(locales);
  expect(typeof options.warningHandler).toBe("function");
  expect(() => options.warningHandler("missing key")).not.toThrow();
});

it("returns the translated message for a known key", () => {
  intl.get.mockReturnValue({ defaultMessage: jest.fn(() => "Saved") });

  expect(getIntlContent("SHENYU.COMMON.SURE")).toBe("Saved");
  expect(intl.get).toHaveBeenCalledWith("SHENYU.COMMON.SURE");
});

it("falls back to the supplied default for an unknown key", () => {
  const defaultMessage = jest.fn((value) => value);
  intl.get.mockReturnValue({ defaultMessage });

  expect(getIntlContent("SHENYU.MISSING.KEY", "fallback")).toBe("fallback");
  expect(defaultMessage).toHaveBeenCalledWith("fallback");
});

it.each([
  ["en-US", "English"],
  ["zh-CN", "中文"],
  [undefined, "中文"],
])("labels the %s locale", (locale, label) => {
  expect(getCurrentLocale(locale)).toBe(label);
});
