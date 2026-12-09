/**
 * /api/v1 의 OpenAPI 명세.
 *
 * 에이전트 도구(GPT Actions, MCP OpenAPI 브리지, LangChain, n8n 등)는 이 명세 하나만 읽고
 * 바로 도구를 만든다. 그래서 설명은 "사람이 읽는 문서" 보다 "모델이 읽고 올바르게 부르도록" 쓴다 —
 * 단위, 날짜, "안 먹음" 표기, 마감 규칙처럼 틀리기 쉬운 것을 필드마다 적는다.
 */

import {
  WEIGHT_MIN, WEIGHT_MAX, WATER_MAX, TEXT_MAX, NOTE_MAX,
  LIST_LIMIT_DEFAULT, LIST_LIMIT_MAX, SKIP,
} from "./daily-log-input";

const DATE_PARAM_DESC =
  "날짜. 한국 날짜 기준 YYYY-MM-DD, 또는 today / yesterday (서버가 한국 시각으로 풀어 준다).";

export function buildOpenApiSpec(serverUrl: string) {
  const errorResponse = (description: string) => ({
    description,
    content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
  });
  const logResponse = (description: string) => ({
    description,
    content: { "application/json": { schema: { $ref: "#/components/schemas/DailyLog" } } },
  });

  const meal = (label: string) => ({
    type: ["string", "null"],
    maxLength: TEXT_MAX,
    description: `${label}에 먹은 것 (자유 입력, 예: "현미밥, 된장찌개, 계란말이"). 안 먹었으면 "${SKIP}". null 이면 칸 비우기.`,
  });

  const writableFields = {
    weight: {
      type: ["number", "null"],
      minimum: WEIGHT_MIN,
      maximum: WEIGHT_MAX,
      description: "체중(kg). 소수 첫째 자리까지 저장된다. 예: 72.4",
    },
    water: {
      type: ["number", "null"],
      minimum: 0,
      maximum: WATER_MAX,
      description: "마신 물(리터, L). ml 가 아니다 — 1500ml 는 1.5. 그날의 누적값을 보낸다(더하기가 아니라 덮어쓰기).",
    },
    exercise: {
      type: ["string", "null"],
      maxLength: TEXT_MAX,
      description: `운동 내용 (자유 입력, 예: "걷기 40분", "PT 1시간"). 운동 안 했으면 "${SKIP}".`,
    },
    breakfast: meal("아침"),
    lunch: meal("점심"),
    dinner: meal("저녁"),
    dinner_alcohol: { type: ["boolean", "null"], description: "저녁에 술을 마셨는지" },
    late_snack: {
      type: ["string", "null"],
      maxLength: TEXT_MAX,
      description: `야식으로 먹은 것. 안 먹었으면 "${SKIP}". 야식은 저녁 이후 늦은 시간의 먹거리.`,
    },
    late_snack_alcohol: { type: ["boolean", "null"], description: "야식 때 술을 마셨는지" },
    custom_field_value: {
      type: ["string", "null"],
      maxLength: TEXT_MAX,
      description:
        "사용자가 만든 맞춤 입력 항목의 값. 항목 이름·종류·선택지는 GET /me 의 custom_field 에 있다(없으면 쓸 수 없음). 선택형이면 선택지 중 하나를 그대로.",
    },
    note: { type: ["string", "null"], maxLength: NOTE_MAX, description: "그날의 메모 (컨디션, 생리, 회식 등)" },
  } as const;

  return {
    openapi: "3.1.0",
    info: {
      title: "SomaLog API",
      version: "1.0.0",
      description: [
        "소마로그(AI 코치와 함께하는 다이어트 기록 앱)의 하루 기록을 조회·생성·수정·삭제한다.",
        "",
        "인증: 앱 설정 > AI 비서 연결 에서 만든 키를 `Authorization: Bearer slk_...` 로 보낸다. 키는 만든 사람 한 명의 기록에만 닿는다.",
        "",
        "하루 기록(daily log)은 날짜(한국 날짜)마다 하나다. id 대신 날짜로 찾는다. 경로의 날짜에는 today / yesterday 도 쓸 수 있다.",
        "기록하기: PATCH /daily-logs/{date} 에 바꿀 칸만 보낸다 (그날 기록이 없으면 새로 만든다). null 은 그 칸 비우기.",
        "저장하면 앱과 똑같이 3일 평균·시작 대비 변화량이 계산되고, 코치의 짧은 피드백(feedback)이 새로 생긴다 — 사용자에게 전해 주면 좋다.",
        "",
        "마감: 하루를 닫으면(POST /daily-logs/{date}/close) 코치의 하루평가(daily_summary)와 한 줄(one_liner)이 생긴다.",
        "마감했거나 건너뛴 날은 읽기 전용이다(409 day_closed). 고치려면 POST /daily-logs/{date}/reopen 으로 다시 연 뒤 고치고, 다시 close 한다. 다시 열면 그날의 하루평가가 지워진다.",
        "",
        "처음 한 번 GET /me 로 오늘 날짜(한국), 목표, 맞춤 입력 항목을 확인하면 좋다.",
        "지우기(DELETE)와 다시 열기(reopen)는 되돌릴 수 없으니 사용자에게 확인한 뒤 부른다.",
        "",
        '오류는 { "error": { "code", "message" } } 모양이다. message 는 사용자에게 그대로 전해도 되는 한국어 문장이다.',
      ].join("\n"),
    },
    servers: [{ url: `${serverUrl}/api/v1` }],
    security: [{ bearerAuth: [] }],
    paths: {
      "/me": {
        get: {
          operationId: "getMe",
          summary: "나·오늘 날짜·다이어트 목표·맞춤 입력 항목 확인",
          description: "대화를 시작할 때 한 번 부르면 좋다. today 는 한국 날짜다.",
          responses: {
            "200": {
              description: "키 주인과 다이어트 정보",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Me" } } },
            },
            "401": errorResponse("키가 없거나 틀림"),
          },
        },
      },
      "/daily-logs": {
        get: {
          operationId: "listDailyLogs",
          summary: "하루 기록 목록",
          description: "기간 안의 하루 기록. 기본은 최근 날짜부터(order=desc). 기록이 없는 빈 날까지 보고 싶지 않으면 has_input=true.",
          parameters: [
            { name: "from", in: "query", schema: { type: "string" }, description: `이 날부터 (포함). ${DATE_PARAM_DESC}`, example: "2026-12-01" },
            { name: "to", in: "query", schema: { type: "string" }, description: `이 날까지 (포함). ${DATE_PARAM_DESC}`, example: "today" },
            { name: "status", in: "query", schema: { type: "string", enum: ["open", "closed", "skipped"] }, description: "open = 아직 마감 전, closed = 마감함, skipped = 건너뜀" },
            { name: "has_input", in: "query", schema: { type: "boolean", default: false }, description: "true 면 무언가 입력한 날만" },
            { name: "order", in: "query", schema: { type: "string", enum: ["desc", "asc"], default: "desc" } },
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: LIST_LIMIT_MAX, default: LIST_LIMIT_DEFAULT } },
            { name: "offset", in: "query", schema: { type: "integer", minimum: 0, default: 0 } },
          ],
          responses: {
            "200": {
              description: "기록 목록. has_more 가 true 면 offset 을 늘려 더 받는다.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["data", "has_more"],
                    properties: {
                      data: { type: "array", items: { $ref: "#/components/schemas/DailyLog" } },
                      has_more: { type: "boolean" },
                    },
                  },
                },
              },
            },
            "400": errorResponse("잘못된 조회 조건"),
            "401": errorResponse("키가 없거나 틀림"),
          },
        },
        post: {
          operationId: "createDailyLog",
          summary: "하루 기록 남기기 (본문에 날짜)",
          description:
            "PATCH /daily-logs/{date} 와 같다 — date 를 본문에 넣는 것만 다르다. date 를 빼면 오늘. 그날 기록이 이미 있으면 보낸 칸만 채우고 200, 새로 만들었으면 201.",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/DailyLogCreate" } } },
          },
          responses: {
            "201": logResponse("새로 만든 기록"),
            "200": logResponse("이미 있던 그날 기록에 채움"),
            "400": errorResponse("입력값 문제 — message 에 무엇이 틀렸는지"),
            "409": errorResponse("마감·건너뛴 날(day_closed) 또는 앱 첫 설정 전(onboarding_required)"),
          },
        },
      },
      "/daily-logs/{date}": {
        parameters: [
          { name: "date", in: "path", required: true, schema: { type: "string" }, description: DATE_PARAM_DESC, example: "today" },
        ],
        get: {
          operationId: "getDailyLog",
          summary: "그날 기록 보기",
          responses: {
            "200": logResponse("그날 기록"),
            "404": errorResponse("그날 기록이 없음"),
          },
        },
        patch: {
          operationId: "updateDailyLog",
          summary: "그날 기록하기·고치기",
          description: [
            "보낸 칸만 바뀐다(다른 칸은 그대로). 그날 기록이 없으면 새로 만든다(201).",
            "null 은 그 칸 비우기. GET 결과를 그대로 보내도 읽기 전용 칸은 무시된다.",
            "미래 날짜, 다이어트 시작일 이전 날짜에는 쓸 수 없다(400). 마감·건너뛴 날은 409 — reopen 먼저.",
          ].join(" "),
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/DailyLogWrite" } } },
          },
          responses: {
            "200": logResponse("고친 뒤의 기록 (feedback 에 코치의 새 피드백)"),
            "201": logResponse("새로 만든 기록"),
            "400": errorResponse("입력값 문제 — message 에 무엇이 틀렸는지"),
            "409": errorResponse("마감·건너뛴 날(day_closed) 또는 앱 첫 설정 전(onboarding_required)"),
          },
        },
        delete: {
          operationId: "deleteDailyLog",
          summary: "그날 기록 지우기",
          description: "그날 입력한 것을 모두 지운다. 되돌릴 수 없으니 사용자에게 확인한 뒤 부른다. 한 칸만 지우려면 PATCH 로 그 칸에 null.",
          responses: {
            "200": {
              description: "지움",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: { date: { type: "string" }, deleted: { type: "boolean", const: true } },
                  },
                },
              },
            },
            "404": errorResponse("그날 기록이 없음"),
            "409": errorResponse("마감·건너뛴 날 — reopen 먼저"),
          },
        },
      },
      "/daily-logs/{date}/close": {
        parameters: [
          { name: "date", in: "path", required: true, schema: { type: "string" }, description: DATE_PARAM_DESC, example: "today" },
        ],
        post: {
          operationId: "closeDailyLog",
          summary: "하루 마감 (코치 하루평가 받기)",
          description: [
            "그날을 닫고 코치의 하루평가(daily_summary)와 한 줄(one_liner)을 만든다. 몇 초 걸릴 수 있다.",
            "이미 마감한 날이면 그대로 돌려준다(already_closed: true). 건너뛴 날도 마감할 수 있다.",
            "celebration 이 있으면(연속 기록, 감량, 역대 최저 등) message 를 사용자에게 축하로 전해 준다.",
          ].join(" "),
          responses: {
            "200": {
              description: "마감한 기록",
              content: { "application/json": { schema: { $ref: "#/components/schemas/CloseResult" } } },
            },
            "400": errorResponse("미래 날짜 등"),
            "404": errorResponse("그날 기록이 없음 — 먼저 기록"),
          },
        },
      },
      "/daily-logs/{date}/reopen": {
        parameters: [
          { name: "date", in: "path", required: true, schema: { type: "string" }, description: DATE_PARAM_DESC },
        ],
        post: {
          operationId: "reopenDailyLog",
          summary: "마감·건너뛴 날 다시 열기",
          description: "마감했거나 건너뛴 날을 다시 열어 고칠 수 있게 한다(앱의 '수정하기'). 그날의 하루평가·한 줄이 지워지므로 사용자에게 확인한 뒤 부르고, 고친 뒤 close 로 다시 마감한다.",
          responses: {
            "200": logResponse("다시 연 기록 (status: open)"),
            "404": errorResponse("그날 기록이 없음"),
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", description: "앱 설정 > AI 비서 연결 에서 만든 키 (slk_...)" },
      },
      schemas: {
        DailyLog: {
          type: "object",
          properties: {
            date: { type: "string", description: "한국 날짜 YYYY-MM-DD", example: "2026-12-09" },
            day: { type: "integer", description: "다이어트 D+N (시작일이 1)" },
            status: { type: "string", enum: ["open", "closed", "skipped"], description: "open = 마감 전(고칠 수 있음), closed = 마감함, skipped = 건너뜀" },
            has_input: { type: "boolean", description: "무언가 입력한 날인지 (앱이 빈 날을 채워 둔 행은 false)" },
            ...writableFields,
            avg_weight_3d: { type: ["number", "null"], description: "최근 3일 평균 체중 (자동 계산)" },
            weight_change: { type: ["number", "null"], description: "시작 체중 대비 변화(kg, 음수 = 감량) (자동 계산)" },
            water_goal: { type: ["number", "null"], description: "그날 적용된 물 목표(L)" },
            feedback: { type: ["string", "null"], description: "코치가 방금 입력에 남긴 짧은 피드백" },
            daily_summary: { type: ["string", "null"], description: "마감 때 코치가 남긴 하루평가" },
            one_liner: { type: ["string", "null"], description: "마감 때 코치가 남긴 한 줄" },
            updated_at: { type: ["string", "null"] },
          },
        },
        DailyLogWrite: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: { ...writableFields },
        },
        DailyLogCreate: {
          type: "object",
          additionalProperties: false,
          properties: {
            date: { type: "string", description: `${DATE_PARAM_DESC} 빼면 오늘.` },
            ...writableFields,
          },
        },
        CloseResult: {
          type: "object",
          properties: {
            log: { $ref: "#/components/schemas/DailyLog" },
            already_closed: { type: "boolean" },
            celebration: {
              type: ["object", "null"],
              description: "이번 마감으로 닿은 기록. 있으면 message 를 사용자에게 전해 준다.",
              properties: {
                kind: { type: "string", examples: ["streak", "loss", "lowest", "goal_reached"] },
                message: { type: "string" },
              },
            },
          },
        },
        Me: {
          type: "object",
          properties: {
            user: { type: "object", properties: { id: { type: "string" }, display_name: { type: ["string", "null"] } } },
            today: { type: "string", description: "오늘(한국 날짜)" },
            timezone: { type: "string", example: "Asia/Seoul" },
            onboarding_complete: { type: "boolean", description: "false 면 앱에서 첫 설정을 마쳐야 기록할 수 있다" },
            diet: {
              type: ["object", "null"],
              properties: {
                mode: { type: "string", enum: ["losing", "maintaining"], description: "losing = 감량 중, maintaining = 목표 달성 후 유지" },
                start_date: { type: "string" },
                day: { type: "integer", description: "오늘이 D+N" },
                start_weight: { type: "number" },
                target_weight: { type: "number" },
                target_months: { type: "integer" },
                water_goal: { type: "number", description: "하루 물 목표(L)" },
                weight_routine: { type: "string", description: "사용자가 체중을 재는 때 (예: 아침 기상 직후)" },
              },
            },
            latest_weight: {
              type: ["object", "null"],
              properties: { date: { type: "string" }, weight: { type: "number" } },
            },
            custom_field: {
              type: ["object", "null"],
              description: "사용자가 만든 맞춤 입력 항목 (custom_field_value 로 기록)",
              properties: {
                name: { type: "string" },
                type: { type: "string", enum: ["text", "select"] },
                options: { type: ["array", "null"], items: { type: "string" } },
              },
            },
          },
        },
        Error: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: {
                  type: "string",
                  enum: ["unauthorized", "forbidden", "onboarding_required", "not_found", "invalid_request", "day_closed", "unavailable"],
                },
                message: { type: "string", description: "사용자에게 그대로 전해도 되는 한국어 설명" },
              },
            },
          },
        },
      },
    },
  };
}
