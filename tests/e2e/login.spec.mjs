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

import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { test } from "./admin.mjs";

async function expectDashboard(page, navigate) {
  const [response] = await Promise.all([
    page.waitForResponse("**/permission/getUserPermissionByNamespace?*"),
    navigate(),
  ]);
  expect(response.ok()).toBe(true);
  const { code, data } = await response.json();
  expect(code).toBe(200);
  expect(data.menu.length).toBeGreaterThan(0);
  await expect(page).toHaveURL(/#\/home$/);
  await expect(
    page.getByRole("button", { name: "admin", exact: true }),
  ).toBeVisible();
}

test("admin can sign in and reload the dashboard", async ({ page }) => {
  await page.goto("/#/user/login");
  // Guard against accidentally exercising the dashboard bundled in the image.
  const manifest = JSON.parse(
    await readFile("dist/.vite/manifest.json", "utf8"),
  );
  await expect(page.locator('script[type="module"]')).toHaveAttribute(
    "src",
    `./${manifest["index.html"].file}`,
  );

  await page.getByPlaceholder("Account").fill("admin");
  await page.getByPlaceholder("Password").fill("123456");
  await expectDashboard(page, () =>
    page.getByRole("button", { name: "Login", exact: true }).click(),
  );
  await expectDashboard(page, () => page.reload());
});
