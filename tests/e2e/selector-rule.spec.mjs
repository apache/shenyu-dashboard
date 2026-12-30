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

// The Chinese labels distinguish the two Add buttons on the plugin page.
test.use({ locale: "zh-CN" });

async function fillMatch(page, name, path) {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "名称" }).fill(name);
  await dialog.getByRole("combobox", { name: "匹配方式" }).click();
  await page.getByRole("option", { name: "and" }).click();
  await dialog.getByRole("textbox", { name: "比较值" }).fill(path);
  await dialog.getByRole("textbox", { name: "执行顺序" }).fill("1");
}

async function rename(page, name, newName, path) {
  const row = page.getByRole("row", { name });
  await row.getByRole("button", { name: "修改" }).click();
  const dialog = page.getByRole("dialog");
  const input = dialog.getByRole("textbox", { name: "名称" });
  await expect(input).toHaveValue(name);
  await expect(dialog.getByRole("textbox", { name: "比较值" })).toHaveValue(
    path,
  );
  await input.fill(newName);
  await dialog.getByRole("button", { name: "确认" }).click();
  const renamed = page.getByRole("row", { name: newName });
  await expect(renamed.getByRole("switch")).toBeChecked();
  return renamed;
}

async function deleteRow(page, row, resource) {
  await row.getByRole("button", { name: "删除" }).click();
  const [list] = await Promise.all([
    page.waitForResponse(`**/${resource}?*`),
    page.getByRole("button", { name: "确认" }).click(),
  ]);
  await expect(list.json()).resolves.toMatchObject({
    code: 200,
    data: { dataList: [] },
  });
  await expect(row).toHaveCount(0);
}

async function toggleAndReload(page, selector, rule, checked) {
  const ruleSwitch = rule.getByRole("switch");
  const selectorSwitch = selector.getByRole("switch");
  await ruleSwitch.click();
  await expect(ruleSwitch).toBeChecked({ checked });
  await selectorSwitch.click();
  await expect(selectorSwitch).toBeChecked({ checked });
  await page.reload();
  await expect(selectorSwitch).toBeChecked({ checked });
  await expect(ruleSwitch).toBeChecked({ checked });
}

test("admin can manage a Mock selector and its rule", async ({ page }) => {
  await signIn(page);
  await page.getByRole("menuitem", { name: "插件列表" }).click();
  await page.getByRole("menuitem", { name: "Mock" }).click();
  await page.getByRole("link", { name: "Mock" }).click();

  await page.getByRole("button", { name: "添加选择器" }).click();
  await fillMatch(page, "sample-selector", "/sample/**");
  await page.getByRole("button", { name: "确认" }).click();
  const selector = await rename(
    page,
    "sample-selector",
    "orders-selector",
    "/sample/**",
  );

  await page.getByRole("button", { name: "添加规则" }).click();
  await fillMatch(page, "sample-rule", "/sample/orders");
  await page
    .getByRole("textbox", { name: "responseContent" })
    .fill('{"orders":[]}');
  await page.getByRole("button", { name: "确认" }).click();
  const rule = await rename(
    page,
    "sample-rule",
    "orders-rule",
    "/sample/orders",
  );

  await toggleAndReload(page, selector, rule, false);
  await toggleAndReload(page, selector, rule, true);

  await deleteRow(page, rule, "rule");
  await deleteRow(page, selector, "selector");
});
