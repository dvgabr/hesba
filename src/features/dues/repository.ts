import { DUE_CATEGORIES, DUE_TYPES, type Due, type DueCategory, type DuePayment, type DueType } from '@/types';
import { AppError, toAppError } from '@/services/errors';
import {
  LOCAL_HOUSEHOLD_ID,
  mutateLocalData,
  watchLocalRows,
  type LocalData,
} from '@/services/local/db';
import { createId } from '@/utils/id';
import { dueSummary, paidMinor, sortDues } from '@/utils/dues';

export interface DueInput {
  type: DueType;
  person: string;
  amountMinor: number;
  description?: string;
  dueDate?: string;
  category: DueCategory;
  notes?: string;
}

export interface DuePaymentInput {
  amountMinor: number;
  paidAt: number;
  note?: string;
}

export function selectDues(data: LocalData): Due[] {
  return sortDues(data.dues ?? []);
}

export function watchDues(
  _householdId: string,
  listener: (dues: Due[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.dues ?? [],
    (dues) => listener(sortDues(dues)),
    onError,
  );
}

function normalizeDate(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed) || !Number.isFinite(new Date(trimmed).getTime())) {
    throw new AppError('due/invalid-date', 'Enter a valid date as YYYY-MM-DD');
  }
  return trimmed;
}

function normalize(values: DueInput): DueInput {
  const person = values.person.trim();
  if (person.length < 2) throw new AppError('due/invalid', 'Enter a person or entity');
  if (!DUE_TYPES.includes(values.type)) throw new AppError('due/invalid', 'Choose a type');
  if (!DUE_CATEGORIES.includes(values.category)) {
    throw new AppError('due/invalid', 'Choose a category');
  }
  if (!Number.isFinite(values.amountMinor) || values.amountMinor <= 0) {
    throw new AppError('due/invalid', 'Enter a valid amount');
  }
  return {
    ...values,
    person,
    description: values.description?.trim() || undefined,
    notes: values.notes?.trim() || undefined,
    dueDate: normalizeDate(values.dueDate),
  };
}

export async function createDue(uid: string, values: DueInput): Promise<string> {
  try {
    const input = normalize(values);
    const id = createId();
    await mutateLocalData((data) => {
      const now = Date.now();
      data.dues.push({
        id,
        householdId: LOCAL_HOUSEHOLD_ID,
        type: input.type,
        person: input.person,
        amountMinor: input.amountMinor,
        description: input.description,
        dueDate: input.dueDate,
        category: input.category,
        notes: input.notes,
        payments: [],
        createdBy: uid,
        updatedBy: uid,
        createdAt: now,
        updatedAt: now,
      });
    }, ['dues']);
    return id;
  } catch (error) {
    throw toAppError(error, 'Unable to save this due record');
  }
}

export async function updateDue(
  uid: string,
  id: string,
  values: DueInput,
): Promise<void> {
  try {
    const input = normalize(values);
    await mutateLocalData((data) => {
      const due = data.dues.find((row) => row.id === id);
      if (!due) throw new AppError('due/missing', 'Due record not found.');
      if (input.amountMinor < paidMinor(due)) {
        throw new AppError(
          'due/below-paid',
          'The amount cannot be lower than payments already recorded.',
        );
      }
      due.type = input.type;
      due.person = input.person;
      due.amountMinor = input.amountMinor;
      due.description = input.description;
      due.dueDate = input.dueDate;
      due.category = input.category;
      due.notes = input.notes;
      due.updatedBy = uid;
      due.updatedAt = Date.now();
    }, ['dues']);
  } catch (error) {
    throw toAppError(error, 'Unable to update this due record');
  }
}

export async function deleteDue(id: string): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const index = data.dues.findIndex((row) => row.id === id);
      if (index === -1) throw new AppError('due/missing', 'Due record not found.');
      data.dues.splice(index, 1);
    }, ['dues']);
  } catch (error) {
    throw toAppError(error, 'Unable to delete this due record');
  }
}

function normalizePayment(values: DuePaymentInput): DuePaymentInput {
  if (!Number.isFinite(values.amountMinor) || values.amountMinor <= 0) {
    throw new AppError('due/invalid-payment', 'Enter a valid payment amount');
  }
  if (!Number.isFinite(values.paidAt) || values.paidAt <= 0) {
    throw new AppError('due/invalid-date', 'Enter a valid payment date');
  }
  return { ...values, note: values.note?.trim() || undefined };
}

export async function recordDuePayment(
  uid: string,
  dueId: string,
  values: DuePaymentInput,
): Promise<string> {
  try {
    const input = normalizePayment(values);
    const paymentId = createId();
    await mutateLocalData((data) => {
      const due = data.dues.find((row) => row.id === dueId);
      if (!due) throw new AppError('due/missing', 'Due record not found.');
      const summary = dueSummary(due);
      if (summary.remainingMinor <= 0) {
        throw new AppError('due/paid', 'This due is already fully paid.');
      }
      if (input.amountMinor > summary.remainingMinor) {
        throw new AppError(
          'due/overpay',
          'The payment is more than the remaining balance.',
        );
      }
      due.payments = Array.isArray(due.payments) ? due.payments : [];
      due.payments.push({
        id: paymentId,
        amountMinor: input.amountMinor,
        paidAt: input.paidAt,
        note: input.note,
        createdAt: Date.now(),
      });
      due.updatedBy = uid;
      due.updatedAt = Date.now();
    }, ['dues']);
    return paymentId;
  } catch (error) {
    throw toAppError(error, 'Unable to record this payment');
  }
}

export async function deleteDuePayment(uid: string, dueId: string, paymentId: string): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const due = data.dues.find((row) => row.id === dueId);
      if (!due) throw new AppError('due/missing', 'Due record not found.');
      const index = due.payments.findIndex((payment) => payment.id === paymentId);
      if (index === -1) throw new AppError('due/missing-payment', 'Payment not found.');
      due.payments.splice(index, 1);
      due.updatedBy = uid;
      due.updatedAt = Date.now();
    }, ['dues']);
  } catch (error) {
    throw toAppError(error, 'Unable to remove this payment');
  }
}

export type { DuePayment };
