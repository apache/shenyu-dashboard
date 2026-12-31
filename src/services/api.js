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

import { stringify } from "qs";
import request from "../utils/request";
import download from "../utils/download";

const baseUrl = document.getElementById("httpPath")?.innerHTML || ".";

// Older Admin versions do not expose the matching-condition catalog.
export function fetchMatchingConditions() {
  return request(`${baseUrl}/matching-conditions?version=1`, {
    method: "GET",
    optional: true,
  });
}

/* add user */
export async function addUser(params) {
  return request(`${baseUrl}/dashboardUser`, {
    method: `POST`,
    body: {
      ...params,
      role: 1,
    },
  });
}

/* delete user */
export async function deleteUser(params) {
  return request(`${baseUrl}/dashboardUser/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

/* update user */
export async function updateUser(params) {
  return request(`${baseUrl}/dashboardUser/${params.id}`, {
    method: `PUT`,
    body: {
      userName: params.userName,
      password: params.password,
      roles: params.roles,
      enabled: params.enabled,
      role: 1,
    },
  });
}

/* check user password */
export async function checkUserPassword() {
  return request(`${baseUrl}/dashboardUser/check/password`, {
    method: `GET`,
  });
}

/* update password */
export async function updatePassword(params) {
  return request(
    `${baseUrl}/dashboardUser/modify-password/${encodeURIComponent(params.id)}`,
    {
      method: `PUT`,
      body: credentialEnvelope(params.envelope),
    },
  );
}

/* get all metadata */
export async function getAllMetadata(params) {
  const { path, currentPage, pageSize, namespaceId } = params;
  return request(
    `${baseUrl}/meta-data/queryList?${stringify(
      path ? params : { currentPage, pageSize, namespaceId },
    )}`,
    {
      method: `GET`,
    },
  );
}

export async function findMetadata(params) {
  return request(`${baseUrl}/meta-data/${params.id}`, {
    method: `GET`,
  });
}

/* addMetadata */
export async function addMetadata(params) {
  return request(`${baseUrl}/meta-data/createOrUpdate`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/* updateMetadata */
export async function updateMetadata(params) {
  return request(`${baseUrl}/meta-data/createOrUpdate`, {
    method: `POST`,
    body: {
      appName: params.appName,
      enabled: params.enabled,
      id: params.id,
      pathDesc: params.pathDesc,
      methodName: params.methodName,
      parameterTypes: params.parameterTypes,
      path: params.path,
      rpcExt: params.rpcExt,
      rpcType: params.rpcType,
      serviceName: params.serviceName,
      namespaceId: params.namespaceId,
    },
  });
}

/* syncData */
export async function syncData() {
  return request(`${baseUrl}/meta-data/syncData`, {
    method: `POST`,
    body: {},
  });
}

/* getfetchMetaGroup */
export async function getfetchMetaGroup() {
  return request(`${baseUrl}/meta-data/findAllGroup`, {
    method: `GET`,
  });
}

/* deleteMetadata */
export async function deleteMetadata(params) {
  return request(`${baseUrl}/meta-data/batchDeleted`, {
    method: `DELETE`,
    body: { ids: [...params.list], namespaceId: params.namespaceId },
  });
}

/* updateEnabled */
export async function updateEnabled(params) {
  return request(`${baseUrl}/meta-data/batchEnabled`, {
    method: `POST`,
    body: {
      ids: params.list,
      enabled: params.enabled,
      namespaceId: params.namespaceId,
    },
  });
}

/* getAllUsers */
export async function getAllUsers(params) {
  const { userName, currentPage, pageSize } = params;
  const myParams = userName ? params : { currentPage, pageSize };
  return request(`${baseUrl}/dashboardUser?${stringify(myParams)}`, {
    method: `GET`,
  });
}

/* findUser */
export async function findUser(params) {
  return request(`${baseUrl}/dashboardUser/${params.id}`, {
    method: `GET`,
  });
}

/* addPlugin */
export async function addPlugin(params) {
  const formData = new FormData();
  formData.append("name", params.name);
  if (params.config !== undefined && params.config !== null) {
    formData.append("config", params.config);
  }
  formData.append("sort", params.sort);
  if (params.sort === 0) {
    formData.append("sortAfter", (params.sortAfter || []).join(","));
    formData.append("sortBefore", (params.sortBefore || []).join(","));
  }
  formData.append("role", params.role);
  formData.append("enabled", params.enabled);
  if (params.file) {
    if (typeof params.file === "string") {
      formData.append("file", params.file);
    } else {
      const base64Data = await readFileAsBase64(params.file);
      formData.append("file", base64Data);
    }
  }
  return request(`${baseUrl}/plugin-template`, {
    method: `POST`,
    body: formData,
  });
}

/* generatePlugin */
export async function generatePlugin({ pluginId, namespaceId }) {
  return request(`${baseUrl}/namespace-plugin/${namespaceId}/${pluginId}`, {
    method: `POST`,
  });
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (event) => {
      const base64String = event.target.result.split(",")[1];
      resolve(base64String);
    };

    reader.onerror = (error) => {
      reject(error);
    };

    reader.readAsDataURL(file);
  });
}

/* deletePlugin */
export async function deletePlugin(params) {
  return request(`${baseUrl}/plugin-template/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

/* updatePlugin */
export async function updatePlugin(params) {
  const formData = new FormData();
  formData.append("ids", params.id);
  formData.append("name", params.name);
  if (params.config !== undefined && params.config !== null) {
    formData.append("config", params.config);
  }
  formData.append("sort", params.sort);
  if (params.sort === 0) {
    formData.append("sortAfter", (params.sortAfter || []).join(","));
    formData.append("sortBefore", (params.sortBefore || []).join(","));
  }
  formData.append("role", params.role);
  formData.append("enabled", params.enabled);
  if (params.file) {
    if (typeof params.file === "string") {
      formData.append("file", params.file);
    } else {
      const base64Data = await readFileAsBase64(params.file);
      formData.append("file", base64Data);
    }
  }
  return request(`${baseUrl}/plugin-template/${params.id}`, {
    method: `PUT`,
    body: formData,
  });
}

/* getAllPlugins */
export async function getAllPlugins(params) {
  return request(`${baseUrl}/plugin-template?${stringify(params)}`, {
    method: `GET`,
  });
}

/* getPluginsByNamespace */
export async function getPluginsByNamespace(params) {
  return request(`${baseUrl}/namespace-plugin?${stringify(params)}`, {
    method: `GET`,
  });
}

/* get Plugins snapshot */
export function activePluginSnapshot() {
  return request(`${baseUrl}/plugin-template/snapshot/active`, {
    method: `GET`,
  });
}

/* get Plugins snapshot By namespace */
export function activePluginSnapshotByNamespace(params) {
  return request(
    `${baseUrl}/namespace-plugin/snapshot/active?namespaceId=${params.namespaceId}`,
    {
      method: `GET`,
    },
  );
}

/* findPlugin */
export async function findPlugin(params) {
  return request(`${baseUrl}/plugin-template/${params.id}`, {
    method: `GET`,
  });
}

/* updatepluginEnabled */
export async function updatepluginEnabled(params) {
  return request(`${baseUrl}/plugin-template/enabled`, {
    method: `POST`,
    body: {
      ids: params.list,
      enabled: params.enabled,
    },
  });
}

/* addAuth */
export async function addAuth(params) {
  return request(`${baseUrl}/appAuth`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/* deleteAuth */
export async function deleteAuth(params) {
  return request(`${baseUrl}/appAuth/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

/* updateAuth */
export async function updateAuth(params) {
  return request(`${baseUrl}/appAuth/${params.id}`, {
    method: `PUT`,
    body: {
      appKey: params.appKey,
      appSecret: params.appSecret,
      enabled: params.enabled,
    },
  });
}

/* syncAuthsData */
export async function syncAuthsData() {
  return request(`${baseUrl}/appAuth/syncData`, {
    method: `POST`,
    body: {},
  });
}

/* getAllAuths */
export async function getAllAuths(params) {
  const { appKey, phone, currentPage, pageSize, namespaceId } = params;
  const myParams =
    appKey || phone ? params : { currentPage, pageSize, namespaceId };
  return request(`${baseUrl}/appAuth/findPageByQuery?${stringify(myParams)}`, {
    method: `GET`,
  });
}

/* findAuthData */
export async function findAuthData(params) {
  return request(`${baseUrl}/appAuth/detail?id=${params.id}`, {
    method: `GET`,
  });
}

/* findAuthDataDel */
export async function findAuthDataDel(params) {
  return request(`${baseUrl}/appAuth/detailPath?id=${params.id}`, {
    method: `GET`,
  });
}

/* get all metadatas */
export async function getAllMetadatas() {
  return request(`${baseUrl}/meta-data/findAll`, {
    method: `GET`,
  });
}

/* update auth */
export async function updateAuthData(params) {
  return request(`${baseUrl}/appAuth/updateDetail`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/* update authDel */
export async function updateAuthDel(params) {
  return request(`${baseUrl}/appAuth/updateDetailPath`, {
    method: `POST`,
    body: params,
  });
}

/* add auth */
export async function addAuthData(params) {
  return request(`${baseUrl}/appAuth/apply`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/* batch enable auth */
export async function updateAuthEnabled(params) {
  return request(`${baseUrl}/appAuth/batchEnabled`, {
    method: `POST`,
    body: {
      ids: params.list,
      enabled: params.enabled,
    },
  });
}

/* batch open auth */
export async function updateAuthOpened(params) {
  return request(`${baseUrl}/appAuth/batchOpened`, {
    method: `POST`,
    body: {
      ids: params.list,
      enabled: params.enabled,
    },
  });
}

/* batch delete auth */
export async function deleteAuths(params) {
  return request(`${baseUrl}/appAuth/batchDelete`, {
    method: `POST`,
    body: [...params.list],
  });
}

/* find auth */
export async function findAuth(params) {
  return request(`${baseUrl}/appAuth/${params.id}`, {
    method: `GET`,
  });
}

/* add selector */
export async function addSelector(params) {
  return request(`${baseUrl}/selector`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/* delete selector */
export async function deleteSelector(params) {
  return request(`${baseUrl}/selector/batch`, {
    method: `DELETE`,
    body: {
      ids: [...params.list],
      namespaceId: params.namespaceId,
    },
  });
}

/* update selector */
export async function updateSelector(params) {
  return request(`${baseUrl}/selector/${params.id}`, {
    method: `PUT`,
    body: {
      ...params,
    },
  });
}

/* enable selector */
export async function enableSelector(params) {
  return request(`${baseUrl}/selector/batchEnabled`, {
    method: `POST`,
    body: {
      ids: params.list,
      enabled: params.enabled,
      namespaceId: params.namespaceId,
    },
  });
}

/* get all selectors */
export async function getAllSelectors(params) {
  return request(`${baseUrl}/selector?${stringify(params)}`, {
    method: `GET`,
  });
}

/* get single selector */
export async function findSelector(params) {
  return request(`${baseUrl}/selector/${params.id}`, {
    method: `GET`,
  });
}

export async function getAllRules(params) {
  return request(`${baseUrl}/rule?${stringify(params)}`, {
    method: `GET`,
  });
}

export async function addRule(params) {
  return request(`${baseUrl}/rule`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

export async function deleteRule(params) {
  return request(`${baseUrl}/rule/batch`, {
    method: `DELETE`,
    body: { ids: [...params.list], namespaceId: params.namespaceId },
  });
}

export async function findRule(params) {
  return request(`${baseUrl}/rule/${params.id}`, {
    method: `GET`,
  });
}

export async function updateRule(params) {
  return request(`${baseUrl}/rule/${params.id}`, {
    method: `PUT`,
    body: {
      ...params,
    },
  });
}

export async function enableRule(params) {
  return request(`${baseUrl}/rule/batchEnabled`, {
    method: `POST`,
    body: {
      ids: params.list,
      enabled: params.enabled,
      namespaceId: params.namespaceId,
    },
  });
}

/* query constants */
export async function queryPlatform() {
  return request(`${baseUrl}/platform/enum`, {
    method: `GET`,
  });
}

/* login */
export async function queryLogin(params = {}) {
  return request(`${baseUrl}/platform/login`, {
    method: `POST`,
    body: credentialEnvelope(params.envelope),
  });
}

export async function querySecretInfo() {
  return fetch(`${baseUrl}/platform/secretInfo`, { cache: "no-store" });
}

function credentialEnvelope(envelope) {
  if (
    envelope?.version !== 1 ||
    ["keyId", "wrappedKey", "iv", "ciphertext"].some(
      (field) => typeof envelope[field] !== "string" || !envelope[field],
    )
  ) {
    throw new Error("Encrypted credentials required");
  }
  const { version, keyId, wrappedKey, iv, ciphertext } = envelope;
  return { version, keyId, wrappedKey, iv, ciphertext };
}

// export configs
export async function asyncConfigExport() {
  return download(`${baseUrl}/configs/export`, {
    method: `GET`,
  });
}

// export configs by namespace
export async function asyncConfigExportByNamespace(params) {
  return download(
    `${baseUrl}/configs/exportByNamespace?namespace=${params.payload.namespace}`,
    {
      method: `GET`,
    },
  );
}

// import configs
export async function asyncConfigImport(params) {
  const formData = new FormData();
  formData.append("namespace", params.namespace);
  formData.append("file", params.file);
  return request(`${baseUrl}/configs/import`, {
    method: `POST`,
    body: formData,
  });
}

// sync on plugin
export async function asyncOnePlugin(params) {
  return request(`${baseUrl}/namespace-plugin/syncPluginData?id=${params.id}`, {
    method: `PUT`,
  });
}

// sync by plugin and namespace
export async function asyncByPluginAndNamespace(params) {
  return request(
    `${baseUrl}/namespace-plugin/syncPluginData?pluginId=${params.pluginId}&namespaceId=${params.namespaceId}`,
    {
      method: `PUT`,
    },
  );
}

// get plugin dropdown list
export async function getPluginDropDownList() {
  return request(`${baseUrl}/plugin-template/all`, {
    method: `GET`,
  });
}

// get plugin dropdown list by namespace
export async function getPluginDropDownListByNamespace(params) {
  return request(
    `${baseUrl}/namespace-plugin/listByNamespace?namespace=${params.namespace}`,
    {
      method: `GET`,
    },
  );
}

// get plugin handle list
export async function getAllPluginHandles(params) {
  return request(`${baseUrl}/plugin-handle?${stringify(params)}`, {
    method: `GET`,
  });
}

// add plugin handle
export async function addPluginHandle(params) {
  return request(`${baseUrl}/plugin-handle`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

// get detail of plugin handle
export async function findPluginHandle(params) {
  return request(`${baseUrl}/plugin-handle/${params.id}`, {
    method: "GET",
  });
}

// update PluginHandle
export async function updatePluginHandle(params) {
  return request(`${baseUrl}/plugin-handle/${params.id}`, {
    method: `PUT`,
    body: {
      ...params,
    },
  });
}

// batchDeletePluginHandle
export async function batchDeletePluginHandle(params) {
  return request(`${baseUrl}/plugin-handle/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

export function fetchPluginHandleByPluginId(params) {
  return request(
    `${baseUrl}/plugin-handle/all/${params.pluginId}/${params.type}`,
    {
      method: `GET`,
    },
  );
}

// create plugin resource
export function addPluginResource(params) {
  return request(
    `${baseUrl}/plugin-template/createPluginResource/${params.id}`,
    {
      method: `PUT`,
      body: params,
    },
  );
}

// fetch dict list
export async function fetchShenYuDicts(params) {
  return request(`${baseUrl}/shenyu-dict?${stringify(params)}`, {
    method: `GET`,
  });
}

// add dict
export async function addShenYuDict(params) {
  return request(`${baseUrl}/shenyu-dict`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

// get dict detail
export async function findShenYuDict(params) {
  return request(`${baseUrl}/shenyu-dict/${params.id}`, {
    method: "GET",
  });
}

// update dict
export async function updateShenYuDict(params) {
  return request(`${baseUrl}/shenyu-dict/${params.id}`, {
    method: `PUT`,
    body: {
      ...params,
    },
  });
}

// batch delete dicts
export async function batchDeleteShenYuDict(params) {
  return request(`${baseUrl}/shenyu-dict/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

export function fetchShenYuDictByType(params) {
  return request(`${baseUrl}/shenyu-dict/all/${params.type}`, {
    method: `GET`,
  });
}

export async function updateShenYuDictEnabled(params) {
  return request(`${baseUrl}/shenyu-dict/batchEnabled`, {
    method: `POST`,
    body: {
      ids: params.list,
      enabled: params.enabled,
    },
  });
}

/* get all roles */
export async function getAllRoles() {
  return request(`${baseUrl}/role/getAllRoles`, {
    method: `GET`,
  });
}

/* get roles by page */
export async function getRoleList(params) {
  const { roleName, currentPage, pageSize } = params;
  let myParams = { ...params };
  if (!roleName) {
    myParams = { currentPage, pageSize };
  }
  return request(`${baseUrl}/role?${stringify(myParams)}`, {
    method: `GET`,
  });
}

/* find role */
export async function findRole(params) {
  return request(`${baseUrl}/role/${params.id}`, {
    method: `GET`,
  });
}

/* add role */
export async function addRole(params) {
  return request(`${baseUrl}/role`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/* delete role */
export async function deleteRole(params) {
  return request(`${baseUrl}/role/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

/* update role */
export async function updateRole(params) {
  return request(`${baseUrl}/role/${params.id}`, {
    method: `PUT`,
    body: {
      roleName: params.roleName,
      description: params.description,
      currentPermissionIds: params.currentPermissionIds,
    },
  });
}

/* get resources by page */
export async function getAllResources(params) {
  const { title, currentPage, pageSize } = params;
  let myParams = { ...params };
  if (!title) {
    myParams = { currentPage, pageSize };
  }
  return request(`${baseUrl}/resource?${stringify(myParams)}`, {
    method: `GET`,
  });
}

/* find resource */
export async function findResource(params) {
  return request(`${baseUrl}/resource/${params.id}`, {
    method: `GET`,
  });
}

/* add resource */
export async function addResource(params) {
  return request(`${baseUrl}/resource`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/* delete resource */
export async function deleteResource(params) {
  return request(`${baseUrl}/resource/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

/* update resource */
export async function updateResource(params) {
  return request(`${baseUrl}/resource/${params.id}`, {
    method: `PUT`,
    body: {
      ...params,
    },
  });
}

/* get buttons by menuId */
export async function getButtons(params) {
  return request(`${baseUrl}/resource/button?id=${params.id}`, {
    method: `GET`,
  });
}

/* get menu tree */
export async function getMenuTree() {
  return request(`${baseUrl}/resource/menu`, {
    method: `GET`,
  });
}

// get userPermission by token
export async function getUserPermissionByToken(params) {
  return request(
    `${baseUrl}/permission/getUserPermissionByToken?token=${params.token}&namespaceId=${params.namespaceId}`,
    {
      method: `GET`,
    },
  );
}

// get userPermission by namespace
export async function getUserPermissionByNamespace(params) {
  return request(
    `${baseUrl}/permission/getUserPermissionByNamespace?namespaceId=${params.namespaceId}`,
    {
      method: `GET`,
    },
  );
}
/* get dataPermision's selectors by page */
export async function getDataPermisionSelectors(params) {
  return request(`${baseUrl}/data-permission/selector?${stringify(params)}`, {
    method: `GET`,
  });
}

/* get dataPermision's rules by page */
export async function getDataPermisionRules(params) {
  return request(`${baseUrl}/data-permission/rules?${stringify(params)}`, {
    method: `GET`,
  });
}

/* add dataPermision's selector */
export async function addDataPermisionSelector(params) {
  return request(`${baseUrl}/data-permission/selector`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/* add dataPermision's rule */
export async function addDataPermisionRule(params) {
  return request(`${baseUrl}/data-permission/rule`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}
// Can't perform a React state update on an unmounted component. This is a no-op, but it indicates a memory leak in your application. To fix, cancel all subscriptions and
/* delete dataPermision's selector */
export async function deleteDataPermisionSelector(params) {
  return request(`${baseUrl}/data-permission/selector`, {
    method: `DELETE`,
    body: {
      ...params,
    },
  });
}

/* delete dataPermision's rule */
export async function deleteDataPermisionRule(params) {
  return request(`${baseUrl}/data-permission/rule`, {
    method: `DELETE`,
    body: {
      ...params,
    },
  });
}

/* get new event recode logs */
export function getNewEventRecodLogList() {
  return request(`${baseUrl}/operation-record/log/list`, {
    method: `GET`,
  });
}

/* sandbox proxyGateway */
export function sandboxProxyGateway() {
  return `${baseUrl}/sandbox/proxyGateway`;
}

export function getRootTag() {
  return request(`${baseUrl}/tag/queryRootTag`, {
    method: `GET`,
  });
}

/* getParentTagId */
export function getParentTagId(id) {
  return request(`${baseUrl}/tag/parentTagId/${id}`, {
    method: `GET`,
  });
}

/* getTagDetail */
export function getTagDetail(id) {
  return request(`${baseUrl}/tag/id/${id}`, {
    method: `GET`,
  });
}

/** add tag */
export function addTag(params) {
  return request(`${baseUrl}/tag`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/** delete tag */
export function deleteTag(params) {
  return request(`${baseUrl}/tag/batchDelete`, {
    method: `DELETE`,
    body: params,
  });
}

/** updateTag */
export function updateTag(params) {
  return request(`${baseUrl}/tag/id/${params.id}`, {
    method: `PUT`,
    body: {
      ...params,
    },
  });
}

/* queryApi: fetch every page so trees and tag views stay complete */
export async function getApi(tagId, currentPage = 1, accumulated = []) {
  const { code, message, data } = await request(
    `${baseUrl}/api?tagId=${tagId}&currentPage=${currentPage}&pageSize=100`,
    { method: `GET` },
  );
  if (code !== 200) {
    return { code, message, data: { dataList: accumulated } };
  }
  const dataList = accumulated.concat(data.dataList || []);
  if (currentPage >= (data.page?.totalPage ?? 1)) {
    return { code, message, data: { ...data, dataList } };
  }
  return getApi(tagId, currentPage + 1, dataList);
}

/* queryApi */
export function getApiDetail(id) {
  return request(`${baseUrl}/api/${id}`, {
    method: `GET`,
  });
}

/* queryMockRequest */
export function getApiMockRequest(apiId) {
  return request(`${baseUrl}/mock/${apiId}`, {
    method: `GET`,
  });
}

/* createOrUpdateMockRequest */
export function createOrUpdateMockRequest(params) {
  return request(`${baseUrl}/mock/insertOrUpdate`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/* createOrUpdateMockRequest */
export function deleteMockRequest(id) {
  return request(`${baseUrl}/mock/${id}`, {
    method: `DELETE`,
  });
}

/** addApi */
export function addApi(params) {
  return request(`${baseUrl}/api`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/** addApi */
export function updateApi(params) {
  return request(`${baseUrl}/api/${params.id}`, {
    method: `PUT`,
    body: {
      ...params,
    },
  });
}

/** delete Api */
export function deleteApi(params) {
  return request(`${baseUrl}/api/batch`, {
    method: `DELETE`,
    body: params,
  });
}

export function fetchProxySelector(params) {
  return request(`${baseUrl}/proxy-selector?${stringify(params)}`, {
    method: `GET`,
  });
}

export function addProxySelector(params) {
  return request(`${baseUrl}/proxy-selector/addProxySelector`, {
    method: `POST`,
    body: params,
  });
}

export function deleteProxySelector(params) {
  return request(`${baseUrl}/proxy-selector/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

export function updateProxySelector(params) {
  return request(`${baseUrl}/proxy-selector/${params.id}`, {
    method: `PUT`,
    body: {
      ...params,
    },
  });
}

export function getDiscoveryTypeEnums() {
  return request(`${baseUrl}/discovery/typeEnums`, {
    method: `GET`,
  });
}

export function postDiscoveryInsertOrUpdate(params) {
  return request(`${baseUrl}/discovery/insertOrUpdate`, {
    method: `POST`,
    body: params,
  });
}

export function getDiscovery(params) {
  return request(`${baseUrl}/discovery?${stringify(params)}`, {
    method: `GET`,
  });
}

export function refreshProxySelector(params) {
  return request(
    `${baseUrl}/proxy-selector/fetch/${params.discoveryHandlerId}`,
    {
      method: `PUT`,
      body: {
        ...params,
      },
    },
  );
}

export function deleteDiscovery(params) {
  return request(
    `${baseUrl}/discovery/${params.discoveryId}?${stringify({
      namespaceId: params.namespaceId,
    })}`,
    {
      method: `DELETE`,
    },
  );
}

export function getAlertReceivers(params) {
  return request(`${baseUrl}/alert/receiver?${stringify(params)}`, {
    method: `GET`,
  });
}

export function getAlertReceiverDetail(params) {
  return request(`${baseUrl}/alert/receiver/${params.id}`, {
    method: `GET`,
  });
}

export function updateAlertReceiver(params) {
  return request(`${baseUrl}/alert/receiver`, {
    method: `PUT`,
    body: {
      ...params,
    },
  });
}

export function addAlertReceiver(params) {
  return request(`${baseUrl}/alert/receiver`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

export function deleteAlertReceivers(params) {
  return request(`${baseUrl}/alert/receiver/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

export function fetchAlertReport(params) {
  return request(`${baseUrl}/alert/receiver/test`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

export function getScaleRules(params) {
  return request(`${baseUrl}/scale/rule?${stringify(params)}`, {
    method: `GET`,
  });
}

export function getAllScalePolicies() {
  return request(`${baseUrl}/scale/policy/getAllPolicies`, {
    method: `GET`,
  });
}

export function getScalePolicy({ id }) {
  return request(`${baseUrl}/scale/policy/${id}`, {
    method: `GET`,
  });
}

export function updateScalePolicy(params) {
  return request(`${baseUrl}/scale/policy`, {
    method: `PUT`,
    body: {
      ...params,
    },
  });
}

export function getScaleRule({ id }) {
  return request(`${baseUrl}/scale/rule/${id}`, {
    method: `GET`,
  });
}

export function addScaleRule(params) {
  return request(`${baseUrl}/scale/rule`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

export function updateScaleRule(params) {
  return request(`${baseUrl}/scale/rule`, {
    method: `PUT`,
    body: {
      ...params,
    },
  });
}

export async function deleteScaleRules(params) {
  return request(`${baseUrl}/scale/rule/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

export function bindingSelector(params) {
  return request(`${baseUrl}/proxy-selector/binding`, {
    method: `POST`,
    body: params,
  });
}

export function updateDiscoveryUpstream(discoveryHandlerId, upstreams) {
  return request(`${baseUrl}/discovery-upstream/${discoveryHandlerId}`, {
    method: `PUT`,
    body: upstreams,
  });
}

/* getNamespaceList */
export async function getNamespaceList() {
  return request(`${baseUrl}/namespace/list`, {
    method: `GET`,
  });
}
/* getAllNamespaces */
export async function getAllNamespaces(params) {
  return request(`${baseUrl}/namespace/findPageByQuery?${stringify(params)}`, {
    method: `GET`,
  });
}
/* insertOrUpdateNamespace */
export async function insertOrUpdateNamespace(params) {
  return request(`${baseUrl}/namespace/insertOrUpdate`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/* findNamespace */
export async function findNamespace(params) {
  return request(`${baseUrl}/namespace/${params.id}`, {
    method: `GET`,
  });
}

/* deleteNamespace */
export async function deleteNamespace(params) {
  return request(`${baseUrl}/namespace/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

/* findNamespacePlugin */
export async function findNamespacePlugin(params) {
  return request(`${baseUrl}/namespace-plugin/${params.id}`, {
    method: `GET`,
  });
}

/* getAllNamespacePlugins */
export async function getAllNamespacePlugins(params) {
  return request(`${baseUrl}/namespace-plugin?${stringify(params)}`, {
    method: `GET`,
  });
}

/* updatepluginEnabled */
export async function updateNamespacePluginEnabled(params) {
  return request(`${baseUrl}/namespace-plugin/enabled`, {
    method: `POST`,
    body: {
      ids: params.list,
      enabled: params.enabled,
      namespaceId: params.namespaceId,
    },
  });
}
/* updateNamespacePluginEnabledByNamespace */
export async function updateNamespacePluginEnabledByNamespace(params) {
  return request(`${baseUrl}/namespace-plugin/enabledByNamespace`, {
    method: `POST`,
    body: {
      ids: params.list,
      enabled: params.enabled,
      namespaceId: params.namespaceId,
    },
  });
}

/* updateNamespacePlugin */
export async function updateNamespacePlugin(params) {
  return request(`${baseUrl}/namespace-plugin/${params.id}`, {
    method: `PUT`,
    body: params,
  });
}

/* deletePlugin */
export async function deleteNamespacePlugin(params) {
  return request(`${baseUrl}/namespace-plugin/batch`, {
    method: `DELETE`,
    body: {
      ids: [...params.list],
      namespaceId: params.namespaceId,
    },
  });
}

// sync all plugin
export async function asyncNamespacePlugin(params) {
  return request(`${baseUrl}/namespace-plugin/syncPluginAll`, {
    method: `POST`,
    body: params,
  });
}

/* getInstancesByNamespace */
export async function getInstancesByNamespace(params) {
  return request(`${baseUrl}/instance?${stringify(params)}`, {
    method: `GET`,
  });
}

/* findInstance */
export async function findInstance(params) {
  return request(`${baseUrl}/instance/${params.id}`, {
    method: `GET`,
  });
}

/* addInstance */
export async function addInstance(params) {
  return request(`${baseUrl}/instance`, {
    method: `POST`,
    body: params,
  });
}

/* updateInstance */
export async function updateInstance(params) {
  return request(`${baseUrl}/instance/${params.id}`, {
    method: `PUT`,
    body: params,
  });
}

/* deleteInstance */
export async function deleteInstance(params) {
  return request(`${baseUrl}/instance/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

/* import swagger */
export async function importSwagger(params) {
  return request(`${baseUrl}/swagger/import`, {
    method: `POST`,
    body: {
      swaggerUrl: params.swaggerUrl,
      projectName: params.projectName,
    },
  });
}

/* mcpServer import swagger */
export async function mcpSwaggerImport(params) {
  return request(`${baseUrl}/swagger/import/mcp`, {
    method: `POST`,
    body: {
      swaggerUrl: params.swaggerUrl,
      projectName: params.projectName,
      namespaceId: params.namespaceId,
    },
  });
}

/* findInstance */
export async function findInstanceAnalysis(params) {
  return request(`${baseUrl}/instance/analysis/${params.namespaceId}`, {
    method: `GET`,
  });
}

/* Registry Center Management APIs */

/* get registry list */
export async function getRegistryList(params) {
  return request(`${baseUrl}/registry/findPageByQuery?${stringify(params)}`, {
    method: `GET`,
  });
}

/* get registry detail */
export async function getRegistryDetail(params) {
  return request(`${baseUrl}/registry/${params.id}`, {
    method: `GET`,
  });
}

/* add or update registry */
export async function insertOrUpdateRegistry(params) {
  return request(`${baseUrl}/registry/insertOrUpdate`, {
    method: `POST`,
    body: {
      ...params,
    },
  });
}

/* delete registry */
export async function deleteRegistry(id) {
  return request(`${baseUrl}/registry/${id}`, {
    method: `DELETE`,
  });
}

/* batch delete registry */
export async function batchDeleteRegistry(params) {
  return request(`${baseUrl}/registry/batch`, {
    method: `DELETE`,
    body: [...params.list],
  });
}

/* ===== AI Proxy - API Key ===== */
/**
 * POST /selector/{selectorId}/ai-proxy-apikey
 * body: { description?, enabled?, namespaceId }
 */
export async function addAiProxyApiKey(params) {
  const { selectorId, description, enabled = true, namespaceId } = params;
  return request(`${baseUrl}/selector/${selectorId}/ai-proxy-apikey`, {
    method: `POST`,
    body: { description, enabled, namespaceId },
  });
}

/**
 * GET /selector/{selectorId}/ai-proxy-apikey?namespaceId=&currentPage=&pageSize=&proxyApiKey=
 */
export async function getAiProxyApiKeys(params) {
  const { selectorId, namespaceId, currentPage, pageSize, proxyApiKey } =
    params;
  const query = stringify({ namespaceId, currentPage, pageSize, proxyApiKey });
  return request(`${baseUrl}/selector/${selectorId}/ai-proxy-apikey?${query}`, {
    method: `GET`,
  });
}

/**
 * PUT /selector/{selectorId}/ai-proxy-apikey/{id}
 */
export async function updateAiProxyApiKey(params) {
  const { selectorId, id, description, enabled, namespaceId } = params;
  return request(`${baseUrl}/selector/${selectorId}/ai-proxy-apikey/${id}`, {
    method: `PUT`,
    body: { description, enabled, namespaceId },
  });
}

/**
 * POST /selector/{selectorId}/ai-proxy-apikey/batchDelete
 * body: { ids: [] }
 */
export async function batchDeleteAiProxyApiKeys(params) {
  const { selectorId, ids } = params;
  return request(
    `${baseUrl}/selector/${selectorId}/ai-proxy-apikey/batchDelete`,
    {
      method: `POST`,
      body: { ids },
    },
  );
}

/**
 * POST /selector/{selectorId}/ai-proxy-apikey/batchEnabled
 * body: { ids: [], enabled: boolean }
 */
export async function batchEnableAiProxyApiKeys(params) {
  const { selectorId, ids, enabled } = params;
  return request(
    `${baseUrl}/selector/${selectorId}/ai-proxy-apikey/batchEnabled`,
    {
      method: `POST`,
      body: { ids, enabled },
    },
  );
}
