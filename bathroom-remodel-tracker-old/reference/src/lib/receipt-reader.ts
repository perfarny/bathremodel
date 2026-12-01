// Reads a receipt screenshot with the AI helper and turns the reviewed result into
// cost lines. The image itself is not stored; only the reviewed numbers are saved.
import { COST_CATEGORIES } from "@/lib/tracker-types";

export const RECEIPT_PROMPT = `Read the attached receipt, order or shopping-cart screenshot for a household bathroom remodel tracker.
Rules:
- Copy only what is visible. Never guess a number; use null when an amount is not shown or cut off.
- Do NOT output the shipping address, any card or account digits, gift card codes, or order numbers.
- "price" is the line total before tax for that item (unit price x quantity) as printed.
- "credits" is the total of rewards points, gift card balances or store credit applied as payment (positive number), else 0.
- "chargedTotal" is the final amount charged after those credits ("Grand Total" / "Order Total").
- "paymentMethod" is a short label without digits, e.g. "Prime Visa", "Visa", "Store pickup - paid", or "" if not shown.
- "status": "paid" if it shows a completed charge or paid order; "ordered" if an order was placed but not yet paid; "estimate" if it is a shopping cart, product page, quote or list that has not been ordered; else "unknown".
- "category" for each item must be one of: ${COST_CATEGORIES.join(", ")}.
Reply with ONLY one fenced code block starting with \`\`\`json on its own line and ending with \`\`\` on its own line, containing one valid JSON object:
{"vendor": string, "date": "YYYY-MM-DD" or "", "status": "paid"|"ordered"|"estimate"|"unknown", "paymentMethod": string, "items": [{"description": string (short product name, max 90 characters), "quantity": number or null, "price": number or null, "category": string}], "subtotal": number or null, "shipping": number or null, "discount": number or null, "tax": number or null, "credits": number, "chargedTotal": number or null}`;

export interface ReceiptItem {
  include: boolean;
  description: string;
  quantity: number | null;
  price: number | null;
  category: string;
  /** Price worked out from the subtotal because the receipt didn't show it. */
  derived: boolean;
}

export interface ReceiptDraft {
  vendor: string;
  date: string;
  status: "paid" | "ordered" | "estimate" | "unknown";
  paymentMethod: string;
  items: ReceiptItem[];
  subtotal: number | null;
  shipping: number | null;
  discount: number | null;
  tax: number | null;
  credits: number;
  chargedTotal: number | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v.replace(/[$,\s]/g, "")) : v;
  return typeof n === "number" && Number.isFinite(n) ? Math.round(Math.abs(n) * 100) / 100 : null;
};
const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
/** Card digits never reach the tracker, even if the model copies them. */
export const stripDigits = (s: string) => s.replace(/[•*·x]{2,}\s*\d+/gi, "").replace(/\d{4,}/g, "").replace(/\s{2,}/g, " ").trim();

function jsonObject(answer: string): unknown {
  const fence = [...answer.matchAll(/(```|~~~)[^\S\n]*json\b/gi)].at(-1);
  let body = answer;
  if (fence?.index !== undefined) {
    const start = fence.index + fence[0].length;
    const end = answer.indexOf(fence[1], start);
    body = answer.slice(start, end >= 0 ? end : undefined);
  }
  const a = body.indexOf("{");
  const b = body.lastIndexOf("}");
  if (a < 0 || b <= a) return undefined;
  const text = body.slice(a, b + 1);
  for (const t of [text, text.replace(/[\u201C\u201D]/g, '"').replace(/,\s*([\]}])/g, "$1")]) {
    try {
      return JSON.parse(t);
    } catch {
      /* try the cleaned version */
    }
  }
  return undefined;
}

export function parseReceipt(answer: string): ReceiptDraft | null {
  const raw = jsonObject(answer);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const items = (Array.isArray(o.items) ? o.items : [])
    .slice(0, 40)
    .map((r): ReceiptItem | null => {
      if (!r || typeof r !== "object") return null;
      const i = r as Record<string, unknown>;
      const description = stripDigits(str(i.description, 120)) || str(i.description, 120);
      if (!description) return null;
      const cat = str(i.category, 40);
      return {
        include: true,
        description,
        quantity: num(i.quantity),
        price: num(i.price),
        category: (COST_CATEGORIES as readonly string[]).includes(cat) ? cat : "Other",
        derived: false,
      };
    })
    .filter((x): x is ReceiptItem => x !== null);
  if (items.length === 0) return null;
  // One missing price with a known subtotal can be worked out exactly.
  const subtotal = num(o.subtotal);
  const missing = items.filter((i) => i.price == null);
  if (missing.length === 1 && subtotal != null) {
    const rest = items.reduce((a, i) => a + (i.price ?? 0), 0);
    const left = r2(subtotal - rest);
    if (left > 0) Object.assign(missing[0], { price: left, derived: true });
  }
  const status = o.status === "paid" || o.status === "ordered" || o.status === "estimate" ? o.status : o.status === "cart" ? "estimate" : "unknown";
  const date = typeof o.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : "";
  return {
    vendor: str(o.vendor, 80),
    date,
    status,
    paymentMethod: stripDigits(str(o.paymentMethod, 60)),
    items,
    subtotal,
    shipping: num(o.shipping),
    discount: num(o.discount),
    tax: num(o.tax),
    credits: num(o.credits) ?? 0,
    chargedTotal: num(o.chargedTotal),
  };
}

/**
 * Each included line's all-in cost: its price plus a share of tax, shipping and
 * discount in proportion to price. The last line absorbs rounding so the lines
 * add up exactly to the order total for the included items.
 */
export function allocate(d: ReceiptDraft): { totals: (number | null)[]; orderTotal: number } {
  const inc = d.items.map((i) => (i.include && i.price != null ? i.price : 0));
  const base = inc.reduce((a, b) => a + b, 0);
  const extras = (d.tax ?? 0) + (d.shipping ?? 0) - (d.discount ?? 0);
  // Share extras only over the items being saved, scaled by their part of the full subtotal.
  const allBase = d.subtotal ?? base;
  const extraShare = allBase > 0 ? extras * (base / allBase) : 0;
  const orderTotal = r2(base + extraShare);
  let running = 0;
  const lastIdx = d.items.reduce((acc, i, idx) => (i.include && i.price != null ? idx : acc), -1);
  const totals = d.items.map((i, idx) => {
    if (!i.include || i.price == null) return null;
    if (idx === lastIdx) return r2(orderTotal - running);
    const t = r2(i.price + (base > 0 ? extraShare * (i.price / base) : 0));
    running = r2(running + t);
    return t;
  });
  return { totals, orderTotal };
}

/** Receipt total for checking: what was charged plus credits applied. */
export function receiptTotal(d: ReceiptDraft): number | null {
  return d.chargedTotal == null ? null : r2(d.chargedTotal + d.credits);
}

/** Largest image sent to the helper (base64 adds about a third on the wire). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Reads a screenshot as base64 (no data: prefix) plus a local preview URL. */
export async function prepareImage(file: File): Promise<{ name: string; content: string; contentType: string; previewUrl: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => (typeof r.result === "string" ? resolve(r.result) : reject(new Error("That image couldn't be read.")));
    r.onerror = () => reject(new Error("That image couldn't be read."));
    r.readAsDataURL(file);
  });
  const ext = (file.type.split("/")[1] || "png").replace(/[^a-z0-9]/gi, "").slice(0, 5) || "png";
  return { name: `receipt.${ext}`, content: dataUrl.slice(dataUrl.indexOf(",") + 1), contentType: file.type || "image/png", previewUrl: URL.createObjectURL(file) };
}
