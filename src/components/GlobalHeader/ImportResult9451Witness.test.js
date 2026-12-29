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

import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import ImportResultModal from "./ImportResultModal";
import parseImportResult from "./parseImportResult";

jest.mock("../../utils/IntlUtils", () => ({ getIntlContent: (key) => key }));

const advisory = {
  code: "PREVIEW_TOKEN_MISSING",
  message: "import proceeded without a preview token; drift was not checked",
};
const partial = {
  pluginImportSuccessCount: 1,
  selectorImportSuccessCount: 0,
  selectorImportFailMessage: "import fail selector: orders",
  ruleImportSuccessCount: 0,
  ruleImportFailMessage: "import fail rule: list-orders",
  PREVIEW_TOKEN_WARNING: advisory,
};
const rendered = (json) =>
  render(<ImportResultModal json={parseImportResult(JSON.stringify(json))} />);
const resultRow = (key) =>
  screen.getByText(`${key}:`, { exact: true }).closest("p");

afterEach(cleanup);

it("preserves the original Admin response in the parser", () => {
  expect(parseImportResult(JSON.stringify(partial))).toEqual(partial);
});
it("shows the selector and rule failure counts and messages from a partial import", () => {
  rendered(partial);
  expect(resultRow("pluginImportSuccessCount").textContent).toContain("1");
  expect(resultRow("selectorImportSuccessCount").textContent).toContain("0");
  expect(resultRow("ruleImportSuccessCount").textContent).toContain("0");
  expect(
    screen.getByText(partial.selectorImportFailMessage, { exact: true }),
  ).toBeTruthy();
  expect(
    screen.getByText(partial.ruleImportFailMessage, { exact: true }),
  ).toBeTruthy();
});
it("shows the entire preview advisory without a hover action", () => {
  rendered(partial);
  expect(screen.getByText(advisory.message, { exact: true })).toBeTruthy();
});
it("shows advisory-only response instead of requiring a failure count", () => {
  rendered({ PREVIEW_TOKEN_WARNING: advisory });
  expect(screen.getByText(advisory.message, { exact: true })).toBeTruthy();
});
it("retains existing successful counts and does not invent absent warning", () => {
  rendered({ pluginImportSuccessCount: 1, metaImportSuccessCount: 2 });
  expect(resultRow("pluginImportSuccessCount").textContent).toContain("1");
  expect(resultRow("metaImportSuccessCount").textContent).toContain("2");
  expect(screen.queryByText(advisory.message, { exact: true })).toBeNull();
});
it("shows successful selector and rule counts without an advisory", () => {
  rendered({ selectorImportSuccessCount: 2, ruleImportSuccessCount: 3 });
  expect(resultRow("selectorImportSuccessCount").textContent).toContain("2");
  expect(resultRow("ruleImportSuccessCount").textContent).toContain("3");
  expect(screen.queryByText(advisory.message, { exact: true })).toBeNull();
});
it("does not try to render a malformed nested advisory object", () => {
  rendered({ PREVIEW_TOKEN_WARNING: { code: "unknown" } });
  expect(
    screen.queryByText("SHENYU.COMMON.IMPORT.PREVIEW.WARNING:"),
  ).toBeNull();
});
