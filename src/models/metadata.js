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

import { message } from "../components/ui/feedback";
import {
  getAllMetadata,
  findMetadata,
  updateMetadata,
  deleteMetadata,
  addMetadata,
  updateEnabled,
  syncData,
} from "../services/api";
import { getIntlContent } from "../utils/IntlUtils";

export default {
  namespace: "metadata",

  state: {
    userList: [],
    total: 0,
    latestQuery: null,
  },

  effects: {
    *fetch(params, { call, put, select }) {
      const query = { ...params.payload };
      const isActiveNamespace = ({ global }) =>
        global.currentNamespaceId === query.namespaceId;
      // A late reload from another namespace must not supersede the active query.
      if (!(yield select(isActiveNamespace))) return;

      yield put({ type: "startQuery", payload: query });
      const json = yield call(getAllMetadata, query);
      const isCurrent = yield select(
        (state) =>
          state.metadata.latestQuery === query && isActiveNamespace(state),
      );
      if (!isCurrent) {
        return;
      }
      if (json.code === 200) {
        let { page, dataList } = json.data;

        dataList = dataList.map((item) => {
          item.key = item.id;
          return item;
        });
        yield put({
          type: "saveUsers",
          payload: {
            total: page.totalCount,
            dataList,
          },
        });
      }
    },
    *fetchItem(params, { call }) {
      const { payload, callback } = params;

      const json = yield call(findMetadata, payload);
      if (json.code === 200) {
        const user = json.data;
        callback(user);
      }
    },
    *add(params, { call, put }) {
      const { payload, callback, fetchValue } = params;

      const json = yield call(addMetadata, payload);
      if (json.code === 200) {
        message.success(getIntlContent("SHENYU.COMMON.RESPONSE.ADD.SUCCESS"));
        callback();
        yield put({ type: "reload", fetchValue });
      } else {
        message.warn(json.message);
      }
    },
    *delete(params, { call, put }) {
      const { payload, fetchValue, callback } = params;
      const { list, namespaceId } = payload;
      const json = yield call(deleteMetadata, { list, namespaceId });
      if (json.code === 200) {
        message.success(
          getIntlContent("SHENYU.COMMON.RESPONSE.DELETE.SUCCESS"),
        );
        callback();
        yield put({ type: "reload", fetchValue });
      } else {
        message.warn(json.message);
      }
    },
    *update(params, { call, put }) {
      const { payload, callback, fetchValue } = params;
      const json = yield call(updateMetadata, payload);
      if (json.code === 200) {
        message.success(
          getIntlContent("SHENYU.COMMON.RESPONSE.UPDATE.SUCCESS"),
        );
        callback();
        yield put({ type: "reload", fetchValue });
      } else {
        message.warn(json.message);
      }
    },
    *updateEn(params, { call, put }) {
      const { payload, fetchValue, callback } = params;

      const json = yield call(updateEnabled, payload);
      if (json.code === 200) {
        message.success(
          getIntlContent("SHENYU.COMMON.RESPONSE.UPDATE.SUCCESS"),
        );
        callback();
        yield put({ type: "reload", fetchValue });
      } else {
        message.warn(json.message);
      }
    },
    *syncDa(params, { call }) {
      const { payload } = params;
      const json = yield call(syncData, payload);
      if (json.code === 200) {
        message.success(getIntlContent("SHENYU.COMMON.RESPONSE.SYNC.SUCCESS"));
      } else {
        message.warn(json.message);
      }
    },
    *reload(params, { put }) {
      const { fetchValue } = params;
      const { path, currentPage, pageSize, namespaceId } = fetchValue;
      const payload = { path, currentPage, pageSize, namespaceId };
      yield put({ type: "fetch", payload });
    },
  },

  reducers: {
    startQuery(state, { payload }) {
      return { ...state, latestQuery: payload };
    },
    saveUsers(state, { payload }) {
      return {
        ...state,
        userList: payload.dataList,
        total: payload.total,
      };
    },
  },
};
