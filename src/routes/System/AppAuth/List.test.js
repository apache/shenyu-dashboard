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
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import ConnectedAuth from "./index";

jest.mock("./AddModal", () => () => null);
jest.mock("./AddTable", () => () => null);
jest.mock("./RelateMetadataLoader", () => () => null);
jest.mock(
  "../../../utils/AuthButton",
  () =>
    ({ children }) =>
      typeof children === "function" ? children({}) : children,
);
jest.mock("../../../utils/IntlUtils", () => ({
  getCurrentLocale: jest.fn(),
  getIntlContent: (key) => key,
}));
jest.mock("../../../components/ui/feedback", () => ({
  message: { warn: jest.fn(), destroy: jest.fn() },
}));

const Auth = ConnectedAuth.WrappedComponent;

const firstRow = {
  id: "row-1",
  key: "row-1",
  appKey: "alpha-key",
  appSecret: "alpha-secret",
  userId: "user-1",
  phone: "13800000001",
  open: true,
  enabled: true,
  dateUpdated: "2026-12-01 00:00:00",
};

const secondRow = {
  id: "row-2",
  key: "row-2",
  appKey: "beta-key",
  appSecret: "beta-secret",
  userId: "user-2",
  phone: "13800000002",
  open: true,
  enabled: true,
  dateUpdated: "2026-12-02 00:00:00",
};

function page(dispatch, authList = [firstRow]) {
  return (
    <Auth
      auth={{ authList, total: 30 }}
      language="en-US"
      currentNamespaceId="ns-1"
      loading={false}
      dispatch={dispatch}
    />
  );
}

it.each([
  ["SHENYU.AUTH.INPUTAPPKEY", "appKey"],
  ["SHENYU.AUTH.TELPHONE", "phone"],
])(
  "clears checked auth rows and delete confirmation when %s changes",
  async (placeholder, field) => {
    const dispatch = jest.fn();
    const { rerender } = render(page(dispatch));
    const checkRow = (appKey) =>
      fireEvent.click(
        within(
          screen.getByText(appKey, { exact: true }).closest("tr"),
        ).getByRole("checkbox"),
      );
    const remove = () =>
      fireEvent.click(screen.getByText("SHENYU.SYSTEM.DELETEDATA"));

    checkRow("alpha-key");
    remove();
    expect(screen.getByText("SHENYU.COMMON.SURE")).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(placeholder), {
      target: { value: "beta" },
    });
    expect(screen.queryByText("SHENYU.COMMON.SURE")).toBeNull();
    expect(
      within(
        screen.getByText("alpha-key", { exact: true }).closest("tr"),
      ).getByRole("checkbox").checked,
    ).toBe(false);

    // Re-checking a stale row before submitting is cleared when the new search runs.
    checkRow("alpha-key");
    dispatch.mockClear();
    fireEvent.click(screen.getByText("SHENYU.SYSTEM.SEARCH"));
    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "auth/fetch",
          payload: expect.objectContaining({ [field]: "beta", currentPage: 1 }),
        }),
      ),
    );
    rerender(page(dispatch, [secondRow]));
    checkRow("beta-key");
    remove();
    fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));
    expect(dispatch).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: "auth/delete",
        payload: { list: ["row-2"] },
      }),
    );
  },
);

it.each([
  ["SHENYU.PLUGIN.BATCH.OPENED", "auth/updateOp"],
  ["SHENYU.PLUGIN.BATCH", "auth/updateEn"],
])("ignores delayed %s callbacks after filters change", (buttonLabel) => {
  const dispatch = jest.fn();
  render(page(dispatch));
  fireEvent.click(
    within(
      screen.getByText("alpha-key", { exact: true }).closest("tr"),
    ).getByRole("checkbox"),
  );
  fireEvent.click(screen.getByText(buttonLabel));
  const detail = dispatch.mock.calls.at(-1)[0];
  expect(detail.type).toBe("auth/fetchItem");

  fireEvent.change(screen.getByPlaceholderText("SHENYU.AUTH.INPUTAPPKEY"), {
    target: { value: "beta" },
  });
  dispatch.mockClear();
  act(() => detail.callback(firstRow));
  expect(dispatch).not.toHaveBeenCalled();
});

it("keeps checked auth rows when paging within the same filters", () => {
  const dispatch = jest.fn();
  const { rerender } = render(page(dispatch));
  fireEvent.click(
    within(
      screen.getByText("alpha-key", { exact: true }).closest("tr"),
    ).getByRole("checkbox"),
  );
  fireEvent.click(screen.getByLabelText("Next"));
  rerender(page(dispatch, [secondRow]));
  fireEvent.click(
    within(
      screen.getByText("beta-key", { exact: true }).closest("tr"),
    ).getByRole("checkbox"),
  );
  fireEvent.click(screen.getByText("SHENYU.SYSTEM.DELETEDATA"));
  fireEvent.click(screen.getByText("SHENYU.COMMON.SURE"));
  expect(dispatch).toHaveBeenLastCalledWith(
    expect.objectContaining({
      type: "auth/delete",
      payload: { list: ["row-1", "row-2"] },
    }),
  );
});
