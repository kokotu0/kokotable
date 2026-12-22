// 씨앗 DB와 쇼핑몰의 실제 주문 조회에서 같은 오류 본문을 요구한다.
export const invalidSorting = [
  ...["false", "true", 0, 1, null, [], {}].map(desc => [[{ id: "status", desc }], "0/desc must be boolean"]),
  ...[false, 0, [], {}].map(key => [[{ id: "status", key }], "0/key must be string or null"]),
  [[{ id: "amount" }, { id: "status", desc: "false" }], "1/desc must be boolean"],
  [[{}], "0/id must be string"],
  [[{ id: 0 }], "0/id must be string"],
  [[null], "0 must be object"],
  [null, "must be array"],
].map(([sorting, error]) => [
  { sorting },
  { detail: "request: 계약(table-request.schema.json)에 맞지 않는다 — /sorting" + (sorting ? "/" : " ") + error },
]);
