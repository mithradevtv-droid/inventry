import { denied, owner } from "@/db/account";
import { createStore, currentStore, listStores } from "@/db/store";
import { fail, text } from "@/db/stock";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  const current = (await currentStore(request, ownerId)).id;
  const stores = (await listStores(ownerId)).map(({ id, name }) => ({ id, name }));
  return Response.json({ stores, current });
}

export async function POST(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  const name = text((await request.json())?.name, 120);
  if (!name) return fail("Enter a store name.");
  await currentStore(request, ownerId);
  const store = await createStore(ownerId, name);
  if (!store) return fail("You already have a store with that name.", 409);
  return Response.json({ id: store.id }, { status: 201 });
}
