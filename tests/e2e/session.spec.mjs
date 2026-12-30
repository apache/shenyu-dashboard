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
import { signIn } from "./sign-in.mjs";

async function expectSignedOut(page) {
  await expect(page).toHaveURL(/#\/user\/login$/);
  await expect(
    page.getByRole("button", { name: "Login", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "admin", exact: true }),
  ).toBeHidden();
}

test("logout keeps the dashboard closed when revisiting home", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("button", { name: "admin", exact: true }).click();
  await page.getByText("Logout", { exact: true }).click();
  await expectSignedOut(page);

  await page.goto("/#/home");
  await expectSignedOut(page);
});

test.describe("session expiry", () => {
  test.use({ sessionLifetimeMs: 5_000 });

  test("Admin rejects an expired session and the user can sign in again", async ({
    page,
  }) => {
    await signIn(page);

    // Reloading home asks Admin for fresh permissions on each attempt.
    await expect(async () => {
      await page.reload();
      await expect(
        page.getByText("Session expired", { exact: true }),
      ).toBeVisible({
        timeout: 2_000,
      });
    }).toPass({ timeout: 15_000 });
    await expectSignedOut(page);
    await signIn(page);
  });
});
