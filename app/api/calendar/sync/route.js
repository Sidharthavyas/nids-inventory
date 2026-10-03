import connectDB from '@/lib/mongodb';
import { serverError } from '@/lib/helpers';
import { calendarStatus, syncAllOrders } from '@/lib/calendarSync';

export const dynamic = 'force-dynamic';
// A full sync can touch many orders; it stops early and reports "pending" if time runs out.
export const maxDuration = 60;

function isCron(request) {
  const secret = String(process.env.CRON_SECRET || '').trim();
  return Boolean(secret) && request.headers.get('authorization') === 'Bearer ' + secret;
}

// Status for the Customers page. When Vercel Cron calls it (with CRON_SECRET), it runs a full sync.
export async function GET(request) {
  try {
    await connectDB();
    if (isCron(request)) return Response.json(await syncAllOrders());
    return Response.json(await calendarStatus());
  } catch (error) {
    return serverError(error, 'Could not read the Google Calendar sync status.');
  }
}

// "Sync now": sync every out-of-date order, retry failures and remove leftover events.
// Send { force: true } to re-send every order (e.g. after deleting events by hand in Google Calendar).
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    await connectDB();
    return Response.json(await syncAllOrders({ force: body && body.force === true }));
  } catch (error) {
    return serverError(error, 'Could not sync with Google Calendar. Please try again.');
  }
}
