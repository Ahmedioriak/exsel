import { Project, Transaction, Notification, CompanySettings, ExpenseBook, MiscExpense, ChatMessage } from '../types';

// Completely stubbed/disabled Firebase services as requested by the user.
// This application now runs entirely offline and uses local Server Storage and LocalStorage for high speed and security.

export const db: any = {};
export const auth: any = {
  currentUser: null,
  onAuthStateChanged: (cb: any) => {
    // Return a dummy unsubscribe function
    return () => {};
  }
};

export function isFirestoreQuotaBroken(): boolean {
  return false;
}

export function checkAndTriggerQuotaBreaker(err: any): boolean {
  return false;
}

export function handleFirestoreError(error: unknown, operationType: string, path: string | null) {
  console.warn("Firebase is disabled. Firestore operation skipped:", operationType, "on path:", path);
}

export async function validateFirestoreConnection(): Promise<boolean> {
  // Always return false to indicate Firebase is disabled/unreachable
  return false;
}

export interface FullCloudData {
  projects: Project[];
  transactions: Transaction[];
  companySettings: CompanySettings | null;
  allowedUsers: any[];
  notifications: Notification[];
  expenseBooks: ExpenseBook[];
  miscExpenses: MiscExpense[];
  aiMessages: ChatMessage[];
}

export async function fetchAllDataFromCloud(): Promise<FullCloudData | null> {
  // Always return null to bypass cloud loading and load from server storage
  return null;
}

// All cloud save/delete routines are turned into safe no-ops
export async function saveProjectToCloud(project: Project) {}
export async function deleteProjectFromCloud(id: string) {}
export async function saveTransactionToCloud(transaction: Transaction) {}
export async function deleteTransactionFromCloud(id: string) {}
export async function saveCompanySettingsToCloud(settings: CompanySettings) {}
export async function saveNotificationToCloud(notification: Notification) {}
export async function saveExpenseBookToCloud(book: ExpenseBook) {}
export async function deleteExpenseBookFromCloud(id: string) {}
export async function saveMiscExpenseToCloud(expense: MiscExpense) {}
export async function deleteMiscExpenseFromCloud(id: string) {}
export async function saveChatMessageToCloud(message: ChatMessage) {}

export async function signInWithGoogleFirebase(): Promise<any> {
  // Return null to trigger the local/mock accounts chooser fallback
  return null;
}

export async function signOutFirebase(): Promise<void> {}
export async function purgeFirestoreCollections(): Promise<void> {}
