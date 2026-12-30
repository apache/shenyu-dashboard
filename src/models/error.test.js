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

import { query } from "../services/error";
import { routerRedux } from "../runtime/router";
import model from "./error";

jest.mock("../services/error", () => ({ query: jest.fn() }));
jest.mock("../runtime/router", () => ({
  routerRedux: {
    push: jest.fn((path) => ({ type: "router/push", payload: path })),
  },
}));

it.each([401, 403, 404, 500])(
  "requests the %i exception page and records the code",
  (code) => {
    const call = jest.fn();
    const put = jest.fn();
    const iterator = model.effects.query({ payload: { code } }, { call, put });

    iterator.next();
    iterator.next();
    iterator.next();
    expect(iterator.next().done).toBe(true);
    expect(call).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenNthCalledWith(1, query, code);
    expect(put).toHaveBeenCalledTimes(2);
    expect(put).toHaveBeenNthCalledWith(1, {
      type: "router/push",
      payload: `/exception/${code}`,
    });
    expect(put).toHaveBeenNthCalledWith(2, {
      type: "trigger",
      payload: code,
    });
    expect(routerRedux.push).toHaveBeenLastCalledWith(`/exception/${code}`);
  },
);

it("stores the selected error code", () => {
  expect(model.reducers.trigger({ error: "" }, { payload: 403 })).toEqual({
    error: 403,
  });
  expect(model.reducers.trigger({ error: 500 }, { payload: 404 })).toEqual({
    error: 404,
  });
});
