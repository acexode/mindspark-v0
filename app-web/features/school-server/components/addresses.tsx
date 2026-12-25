"use client";

import { chooseAddress } from "@/features/school-server/server/actions";
import { addressUrl, spoken, type ServerAddress } from "@/lib/domain/school-server/address";
import { Said } from "./said";
import { useSaid } from "./use-said";

interface Props {
  addresses: ServerAddress[];
  chosen: string;
  port: number;
  admin: boolean;
}

/** For a computer on more than one network. The likeliest is already shown; this is for when it was the wrong guess. */
export function Addresses({ addresses, chosen, port, admin }: Props) {
  const { pending, said, run } = useSaid();
  return (
    <details className="srv-fold">
      <summary>Doesn&apos;t it open on a phone? This computer has {addresses.length} addresses</summary>
      <p>
        First check that the phone is on the same Wi-Fi as this computer. If it is, try the next address in the phone&apos;s browser.
        {admin && " When you find the one that works, choose it here, so that QR codes and slips use it."}
      </p>
      <ul>
        {addresses.map((a) => (
          <li key={a.address}>
            <b>{spoken(addressUrl(a.address, port))}</b>
            <span>
              {a.name}
              {a.doubtful && ". Made by another program, so it is unlikely to work"}
            </span>
            {a.address === chosen ? (
              <em>In use</em>
            ) : (
              admin && (
                <button type="button" className="btn btn--secondary btn--sm" disabled={pending} onClick={() => run(() => chooseAddress(a.address))}>
                  Use this one
                </button>
              )
            )}
          </li>
        ))}
      </ul>
      <Said said={said} />
    </details>
  );
}
