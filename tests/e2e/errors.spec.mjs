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

import { expect } from "@playwright/test";
import { test } from "./admin.mjs";
import { expectDashboard, signIn } from "./sign-in.mjs";

const eventLogPath = "/operation-record/log/list";

function recentEvents(page) {
  return page.getByRole("group", { name: "Recent events" });
}

async function expectEventLogs(page, navigate) {
  const [response] = await Promise.all([
    page.waitForResponse(eventLogPath),
    navigate(),
  ]);
  expect(response.ok()).toBe(true);
  const { code, data } = await response.json();
  expect(code).toBe(200);
  expect(Array.isArray(data)).toBe(true);
  await expect(
    recentEvents(page).getByText(String(data.length), { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Unable to load event logs.")).toBeHidden();
}

// Only the next event log GET is intercepted. Sign-in and recovery use Admin.
test.beforeEach(async ({ page }) => {
  await expectEventLogs(page, () => signIn(page));
});

test("an injected HTTP 401 prompts the user to sign in again and reloads events after login", async ({
  page,
}) => {
  await page.route(eventLogPath, (route) => route.fulfill({ status: 401 }), {
    times: 1,
  });
  const [response] = await Promise.all([
    page.waitForResponse(eventLogPath),
    page.reload(),
  ]);
  expect(response.status()).toBe(401);
  await expect(page.getByText("Session expired")).toBeVisible();
  await expect(page.getByText("Please sign in again.")).toBeVisible();
  await expect(page).toHaveURL(/#\/user\/login$/);
  await expect(page.getByRole("button", { name: "Login" })).toBeVisible();

  await expectEventLogs(page, () => signIn(page));
});

test("an injected network failure leaves the dashboard usable and events recover on reload", async ({
  page,
}) => {
  await page.route(eventLogPath, (route) => route.abort("connectionreset"), {
    times: 1,
  });
  await expectDashboard(page, () => page.reload());
  await expect(page.getByText("Unable to load event logs.")).toBeVisible();
  await expect(recentEvents(page).getByText("Unavailable")).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Active plugins" }).getByText(/^\d+$/),
  ).toBeVisible();

  await expectEventLogs(page, () => page.reload());
});
