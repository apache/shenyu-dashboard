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

import "regenerator-runtime/runtime";
import React from "react";
import { createMemoryHistory } from "history";
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { renderWithProviders } from "../../../../tests/renderWithProviders";
import { message } from "../../../components/ui/feedback";
import shenyuDict from "../../../models/shenyuDict";
import createApp from "../../../runtime/createApp";
import {
  batchDeleteShenYuDict,
  fetchShenYuDicts,
  findShenYuDict,
  updateShenYuDict,
} from "../../../services/api";
import Dict from "./index";

jest.mock("../../../services/api", () => ({
  batchDeleteShenYuDict: jest.fn(),
  fetchShenYuDicts: jest.fn(),
  findShenYuDict: jest.fn(),
  updateShenYuDict: jest.fn(),
}));
jest.mock("../../../utils/IntlUtils", () => ({
  getCurrentLocale: jest.fn(),
  getIntlContent: (key) => key,
}));

const saved = {
  id: "env-1",
  type: "apidocEnv",
  dictCode: "stage",
  dictName: "Staging",
  dictValue: "https://stage.example.org",
  desc: "Staging API",
  sort: 0,
  enabled: false,
};

function page(rows, totalCount = rows.length) {
  return {
    code: 200,
    data: { dataList: rows.map((row) => ({ ...row })), page: { totalCount } },
  };
}

let app;
function renderDictionary(permission) {
  app = createApp({ history: createMemoryHistory() });
  app.model({
    namespace: "global",
    state: {
      language: "en-US",
      permissions: { button: [{ perms: `system:dict:${permission}` }] },
    },
  });
  app.model({ namespace: "loading", state: { effects: {} } });
  app.model({
    ...shenyuDict,
    effects: { ...shenyuDict.effects },
    reducers: { ...shenyuDict.reducers },
  });
  app.start();
  renderWithProviders(<Dict />, {
    store: app._store, // eslint-disable-line no-underscore-dangle
  });
}

afterEach(() => {
  cleanup();
  app.unmodel("shenyuDict");
  message.destroy();
  jest.resetAllMocks();
});

it("keeps the edited value in the form and the saved value in the table until retry succeeds", async () => {
  const edited = { ...saved, dictValue: "https://staging.example.org" };
  fetchShenYuDicts
    .mockResolvedValueOnce(page([saved]))
    .mockResolvedValueOnce(page([edited]));
  findShenYuDict.mockResolvedValueOnce({ code: 200, data: { ...saved } });
  updateShenYuDict
    .mockResolvedValueOnce({ code: 500, message: "Dictionary update rejected" })
    .mockResolvedValueOnce({ code: 200 });
  const field = "SHENYU.DIC.VALUE";
  const success = "SHENYU.COMMON.RESPONSE.UPDATE.SUCCESS";
  const save = () => fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));

  renderDictionary("edit");
  await screen.findByText(saved.dictValue);
  fireEvent.click(screen.getByText("SHENYU.SYSTEM.EDITOR"));
  const input = await screen.findByPlaceholderText(field);
  expect(findShenYuDict).toHaveBeenCalledWith({ id: saved.id });
  expect(input.value).toBe(saved.dictValue);
  fireEvent.change(input, { target: { value: edited.dictValue } });
  save();

  await screen.findByText("Dictionary update rejected");
  expect(updateShenYuDict.mock.calls).toStrictEqual([[edited]]);
  expect(screen.queryByText(success)).toBeNull();
  expect(screen.getByPlaceholderText(field).value).toBe(edited.dictValue);
  expect(screen.getByText(saved.dictValue)).toBeTruthy();
  expect(screen.queryByText(edited.dictValue)).toBeNull();
  expect(fetchShenYuDicts).toHaveBeenCalledTimes(1);

  save();
  await screen.findByText(success);
  await screen.findByText(edited.dictValue);
  expect(updateShenYuDict.mock.calls).toStrictEqual([[edited], [edited]]);
  expect(fetchShenYuDicts).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(saved.dictValue)).toBeNull();
  await waitFor(() => expect(screen.queryByPlaceholderText(field)).toBeNull());
});

function confirmDelete() {
  fireEvent.click(screen.getByText("SHENYU.SYSTEM.DELETEDATA"));
  fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));
}

it("keeps the last dictionary entry selected on page two when deletion is rejected", async () => {
  const firstPage = Array.from({ length: 12 }, (_, index) => ({
    ...saved,
    id: `entry-${index}`,
    dictCode: `code-${index}`,
    dictName: `Environment ${index}`,
  }));
  fetchShenYuDicts
    .mockResolvedValueOnce(page(firstPage, 13))
    .mockResolvedValueOnce(page([saved], 13))
    .mockResolvedValueOnce(page(firstPage));
  batchDeleteShenYuDict
    .mockResolvedValueOnce({ code: 500, message: "Dictionary entry in use" })
    .mockResolvedValueOnce({ code: 200 });
  const payload = { list: [saved.id] };
  const success = "SHENYU.COMMON.RESPONSE.DELETE.SUCCESS";

  renderDictionary("delete");
  await screen.findByText(firstPage[0].dictName);
  fireEvent.click(screen.getByLabelText("Next"));
  const last = await screen.findByText(saved.dictName);
  expect(fetchShenYuDicts).toHaveBeenLastCalledWith(
    expect.objectContaining({ currentPage: 2, pageSize: 12 }),
  );
  fireEvent.click(within(last.closest("tr")).getByRole("checkbox"));
  confirmDelete();

  await screen.findByText("Dictionary entry in use");
  expect(batchDeleteShenYuDict.mock.calls).toStrictEqual([[payload]]);
  expect(screen.queryByText(success)).toBeNull();
  expect(fetchShenYuDicts).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText("Page 2").getAttribute("aria-current")).toBe(
    "page",
  );
  const row = screen.getByText(saved.dictName).closest("tr");
  expect(within(row).getByRole("checkbox").checked).toBe(true);

  confirmDelete();
  await screen.findByText(success);
  await screen.findByText(firstPage[0].dictName);
  expect(batchDeleteShenYuDict.mock.calls).toStrictEqual([
    [payload],
    [payload],
  ]);
  expect(fetchShenYuDicts).toHaveBeenCalledTimes(3);
  expect(fetchShenYuDicts).toHaveBeenLastCalledWith(
    expect.objectContaining({ currentPage: 1, pageSize: 12 }),
  );
  expect(screen.queryByText(saved.dictName)).toBeNull();
});
