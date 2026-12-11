import { NextResponse } from "next/server";
import {
  isExpenseCategory,
  isExpensePaymentMethod,
  isExpensePerson,
  formatTripDateKey,
  splitKrwByLocal,
  type Expense,
  type ExpenseImage,
  type ExpensePerson,
} from "@/lib/expenses";
import { CURRENCY_INFO } from "@/lib/currency";
import { supabase } from "@/lib/supabase";
import { getTripBySlug, TRIPS, type TripConfig } from "@/lib/trips";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const IMAGE_PATH = /^expenses\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpe?g|png|webp)$/i;
const SELECT_EXPENSE = "*, expense_images(id, storage_path, sort_order)";

type ExpenseRow = Omit<Expense, "amount_local" | "exchange_rate_krw_per_unit" | "share_gahyun_local" | "share_minu_local" | "images"> & {
  amount_local: number | string;
  exchange_rate_krw_per_unit: number | string;
  share_gahyun_local: number | string;
  share_minu_local: number | string;
  expense_images?: { id: string; storage_path: string; sort_order: number }[];
};

const toExpense = (row: ExpenseRow): Expense => {
  const { expense_images: expenseImages = [], ...data } = row;
  return {
  ...data,
  amount_local: Number(data.amount_local),
  exchange_rate_krw_per_unit: Number(data.exchange_rate_krw_per_unit),
  share_gahyun_local: Number(data.share_gahyun_local),
  share_minu_local: Number(data.share_minu_local),
  images: expenseImages.sort((a, b) => a.sort_order - b.sort_order).map((image): ExpenseImage => ({
    id: image.id,
    path: image.storage_path,
    sort_order: image.sort_order,
    url: supabase.storage.from("expense-images").getPublicUrl(image.storage_path).data.publicUrl,
  })),
};
};

const isRealDate = (value: string) => {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const getTripBySlugParam = (value: unknown) => (typeof value === "string" ? getTripBySlug(value) : null);
const getTripById = (id: unknown) => TRIPS.find((trip) => trip.id === id) ?? null;
const invalidTrip = () => NextResponse.json({ error: "여행 정보를 확인해 주세요." }, { status: 400 });

const optionalText = (value: unknown, max: number) => {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed || null : undefined;
};

/** 여행 통화의 소수점 자릿수로 반올림한 금액. 최소 단위(바트 0.01, 엔 1) 미만이면 undefined. */
const money = (value: unknown, fractionDigits: number, allowZero = false) => {
  const number = typeof value === "number" || typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(number)) return undefined;
  const factor = 10 ** fractionDigits;
  const rounded = Math.round(number * factor) / factor;
  if (rounded < (allowZero ? 0 : 1 / factor)) return undefined;
  return rounded;
};

/**
 * 1단위당 원화 환율. 소수 6자리까지만 허용하고, 부동소수점 오차(8.2009 * 1e6 = 8200900.000000001)는 허용한다.
 * 허용하지 않는 값이면 undefined, 통과하면 6자리로 정규화한 값을 돌려준다.
 */
const exchangeRate = (value: unknown) => {
  const number = typeof value === "number" || typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(number) || number <= 0) return undefined;
  const scaled = number * 1_000_000;
  if (Math.abs(scaled - Math.round(scaled)) > 1e-6) return undefined;
  const rounded = Math.round(scaled) / 1_000_000;
  return rounded > 0 ? rounded : undefined;
};

const integerMoney = (value: unknown, optional = false) => {
  if (optional && (value == null || value === "")) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
};

const parseInput = (body: Record<string, unknown>, trip: TripConfig) => {
  const digits = CURRENCY_INFO[trip.currency.code].fractionDigits;
  const scale = 10 ** digits;
  const purchasedDate = typeof body.purchased_at === "string" ? new Date(body.purchased_at) : null;
  const purchasedAt = purchasedDate && Number.isFinite(purchasedDate.getTime()) && purchasedDate.getTime() <= Date.now() + 5 * 60 * 1000 ? body.purchased_at as string : null;
  const itemName = optionalText(body.item_name, 100);
  const customCategory = optionalText(body.custom_category, 30);
  const merchant = optionalText(body.merchant, 100);
  const memo = optionalText(body.memo, 500);
  const amountLocal = money(body.amount_local, digits);
  const rate = exchangeRate(body.exchange_rate_krw_per_unit);
  const actualKrw = integerMoney(body.actual_amount_krw, true);
  const rateDate = typeof body.exchange_rate_date === "string" && isRealDate(body.exchange_rate_date) ? body.exchange_rate_date : null;
  const payer = body.payer;
  const participants = Array.isArray(body.participants) ? body.participants : null;
  const shares = body.shares_local && typeof body.shares_local === "object" ? body.shares_local as Record<string, unknown> : null;
  const gahyunLocal = shares ? money(shares.gahyun, digits, true) : undefined;
  const minuLocal = shares ? money(shares.minu, digits, true) : undefined;
  const paths = Array.isArray(body.image_paths) ? body.image_paths : null;

  if (rate === undefined) return { error: "환율을 확인해 주세요. 소수점 6자리까지 입력할 수 있어요." } as const;

  if (!purchasedAt || !itemName || customCategory === undefined || merchant === undefined || memo === undefined || !isExpenseCategory(body.category)
    || !isExpensePaymentMethod(body.payment_method) || amountLocal === undefined || actualKrw === undefined || !rateDate
    || !isExpensePerson(payer) || !participants || participants.length < 1 || participants.length > 2
    || participants.some((person) => !isExpensePerson(person)) || new Set(participants).size !== participants.length
    || gahyunLocal === undefined || minuLocal === undefined || !paths || paths.length > 5
    || paths.some((path) => typeof path !== "string" || !IMAGE_PATH.test(path)) || new Set(paths).size !== paths.length
    || (body.payment_method !== "card" && actualKrw !== null)
    || (purchasedDate && rateDate && rateDate > formatTripDateKey(purchasedDate.toISOString(), trip.timeZone))
    || (customCategory !== null && body.category !== "other")) {
    return { error: "입력 내용을 확인해 주세요." } as const;
  }
  const selected = new Set<ExpensePerson>(participants as ExpensePerson[]);
  if ((!selected.has("gahyun") && gahyunLocal !== 0) || (!selected.has("minu") && minuLocal !== 0)
    || (selected.has("gahyun") && gahyunLocal <= 0) || (selected.has("minu") && minuLocal <= 0)
    || Math.round((gahyunLocal + minuLocal) * scale) !== Math.round(amountLocal * scale)) {
    return { error: "비용 사용자별 분담액 합계가 결제 금액과 달라요." } as const;
  }

  const amountKrw = Math.round(amountLocal * rate);
  if (amountKrw <= 0) return { error: "환산 금액을 확인해 주세요." } as const;
  const effectiveKrw = actualKrw ?? amountKrw;
  const krwShares = splitKrwByLocal({ effectiveKrw, payer, totalLocal: amountLocal, gahyunLocal });
  return {
    data: {
      trip_id: trip.id, currency: trip.currency.code,
      purchased_at: new Date(purchasedAt).toISOString(), item_name: itemName, category: body.category,
      custom_category: customCategory,
      merchant, payment_method: body.payment_method, amount_local: amountLocal,
      exchange_rate_krw_per_unit: rate, exchange_rate_date: rateDate,
      exchange_rate_source: body.rate_manually_edited === true ? "manual_override" : "frankfurter",
      amount_krw: amountKrw, actual_amount_krw: actualKrw, payer,
      share_gahyun_local: gahyunLocal, share_minu_local: minuLocal,
      share_gahyun_krw: krwShares.gahyun, share_minu_krw: krwShares.minu,
      memo, image_paths: paths as string[],
    },
  } as const;
};

const removeStorage = async (paths: string[]) => {
  if (!paths.length) return null;
  const { error } = await supabase.storage.from("expense-images").remove(paths);
  return error;
};

const saveImages = async (expenseId: string, paths: string[]) => {
  if (!paths.length) return;
  const { error } = await supabase.from("expense_images").insert(
    paths.map((storage_path, sort_order) => ({ expense_id: expenseId, storage_path, sort_order })),
  );
  if (error) throw error;
};

export async function GET(request: Request) {
  const trip = getTripBySlugParam(new URL(request.url).searchParams.get("trip"));
  if (!trip) return invalidTrip();
  const { data, error } = await supabase.from("expenses").select(SELECT_EXPENSE).eq("trip_id", trip.id).order("purchased_at", { ascending: false });
  if (error) {
    console.error("Expense list failed", error);
    return NextResponse.json({ error: "지출 내역을 불러오지 못했어요." }, { status: 500 });
  }
  return NextResponse.json({ data: (data ?? []).map((row) => toExpense(row as ExpenseRow)) });
}

export async function POST(request: Request) {
  let newPaths: string[] = [];
  let createdId: string | null = null;
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ error: "입력 내용을 확인해 주세요." }, { status: 400 });
    const trip = getTripBySlugParam((body as Record<string, unknown>).trip);
    if (!trip) return invalidTrip();
    const input = parseInput(body as Record<string, unknown>, trip);
    if (!input.data) return NextResponse.json({ error: input.error }, { status: 400 });
    const { image_paths, ...row } = input.data;
    newPaths = image_paths;
    const { data, error } = await supabase.from("expenses").insert(row).select("id").single();
    if (error) throw error;
    createdId = data.id;
    try {
      await saveImages(data.id, image_paths);
    } catch (error) {
      await supabase.from("expenses").delete().eq("id", data.id);
      throw error;
    }
    const saved = await supabase.from("expenses").select(SELECT_EXPENSE).eq("id", data.id).single();
    if (saved.error) throw saved.error;
    return NextResponse.json({ data: toExpense(saved.data as ExpenseRow) }, { status: 201 });
  } catch (error) {
    if (createdId) await supabase.from("expenses").delete().eq("id", createdId);
    if (newPaths.length) await removeStorage(newPaths);
    console.error("Expense create failed", error);
    return NextResponse.json({ error: "지출을 저장하지 못했어요." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !UUID_PATTERN.test(id)) return NextResponse.json({ error: "지출 ID를 확인해 주세요." }, { status: 400 });
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ error: "입력 내용을 확인해 주세요." }, { status: 400 });
    // 수정은 저장된 지출이 속한 여행의 통화와 시간대로 검증한다. 요청이 보낸 여행 정보는 신뢰하지 않는다.
    const current = await supabase.from("expenses").select("trip_id, expense_images(storage_path)").eq("id", id).single();
    if (current.error) return NextResponse.json({ error: "지출 내역을 찾지 못했어요." }, { status: 404 });
    const trip = getTripById(current.data.trip_id);
    if (!trip) return invalidTrip();
    const input = parseInput(body as Record<string, unknown>, trip);
    if (!input.data) return NextResponse.json({ error: input.error }, { status: 400 });
    const oldPaths = (current.data.expense_images ?? []).map((image: { storage_path: string }) => image.storage_path);
    const { image_paths, ...row } = input.data;
    const { error } = await supabase.from("expenses").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) throw error;
    const deleted = await supabase.from("expense_images").delete().eq("expense_id", id);
    if (deleted.error) throw deleted.error;
    await saveImages(id, image_paths);
    const stalePaths = oldPaths.filter((path) => !image_paths.includes(path));
    if (stalePaths.length) {
      const cleanupError = await removeStorage(stalePaths);
      if (cleanupError) console.warn("Expense stale image cleanup failed", cleanupError);
    }
    const saved = await supabase.from("expenses").select(SELECT_EXPENSE).eq("id", id).single();
    if (saved.error) throw saved.error;
    return NextResponse.json({ data: toExpense(saved.data as ExpenseRow) });
  } catch (error) {
    console.error("Expense update failed", error);
    return NextResponse.json({ error: "지출을 수정하지 못했어요." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !UUID_PATTERN.test(id)) return NextResponse.json({ error: "지출 ID를 확인해 주세요." }, { status: 400 });
  try {
    const current = await supabase.from("expenses").select("id, expense_images(storage_path)").eq("id", id).single();
    if (current.error) return NextResponse.json({ error: "지출 내역을 찾지 못했어요." }, { status: 404 });
    const paths = (current.data.expense_images ?? []).map((image: { storage_path: string }) => image.storage_path);
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (error) throw error;
    const cleanupError = await removeStorage(paths);
    if (cleanupError) console.warn("Expense image cleanup after delete failed", { id, cleanupError });
    return NextResponse.json({ data: { id: current.data.id, storage_cleanup_warning: Boolean(cleanupError) } });
  } catch (error) {
    console.error("Expense delete failed", error);
    return NextResponse.json({ error: "지출을 삭제하지 못했어요." }, { status: 500 });
  }
}
