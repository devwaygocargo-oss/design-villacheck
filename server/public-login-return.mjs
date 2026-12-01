import {isVillaReference} from "./villa-reference.mjs";

const validReference = value => isVillaReference(value,{caseInsensitivePrefix:true});

/** @returns {{page: "verify"|"user-precheck"|"user-dashboard", item: string}} */
export function publicLoginReturn(value) {
  if (typeof value === "string" && value.startsWith("precheck:")) {
    const item = value.slice("precheck:".length);
    if (!item || validReference(item)) return {page: "user-precheck", item};
  }
  return validReference(value) ? {page: "verify", item: value} : {page: "user-dashboard", item: ""};
}

export function publicLoginHash(value) {
  const {page, item} = publicLoginReturn(value);
  const params = new URLSearchParams({page});
  if (item) params.set("item", item);
  return "#" + params;
}
