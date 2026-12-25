"use client";

import { useState } from "react";
import { Printer } from "@phosphor-icons/react";
import { QrCode } from "@/components/ui/qr-code";
import { spoken } from "@/lib/domain/school-server/address";

/** One A4 page for the wall. The Wi-Fi's name is typed for this sheet only, and kept nowhere. */
export function Poster({ school, logo, url }: { school: string; logo: string | null; url: string }) {
  const [wifi, setWifi] = useState("");
  const address = spoken(url);
  return (
    <>
      <div className="srv-print no-print">
        <div className="field">
          <label className="field__label" htmlFor="srv-wifi">
            Name of the school&apos;s Wi-Fi
          </label>
          <input id="srv-wifi" className="input" maxLength={32} value={wifi} onChange={(e) => setWifi(e.target.value)} autoComplete="off" aria-describedby="srv-wifi-hint" />
          <p className="field__hint" id="srv-wifi-hint">
            Leave it empty to write it on the sheet by hand.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => window.print()}>
          <Printer size={20} aria-hidden /> Print
        </button>
      </div>
      <div className="srv-paper">
        <article className="poster">
          <header>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logo && <img src={logo} alt="" />}
            <p>{school}</p>
          </header>
          <h1>Mindspark, on your phone or laptop</h1>
          <ol>
            <li>
              <b>Join the school&apos;s Wi-Fi</b>
              {wifi.trim() ? <span className="poster__wifi">{wifi.trim()}</span> : <span className="poster__line" aria-label="Write its name here" />}
            </li>
            <li>
              <b>Point your camera here</b>
              <span>If your phone says there is no internet, stay on this Wi-Fi.</span>
            </li>
          </ol>
          <QrCode text={url} label={`QR code for ${url}`} className="poster__qr" />
          <p className="poster__or">or type this at the top of your browser</p>
          <p className="poster__address" data-long={address.length > 15 || undefined}>
            {address}
          </p>
          <footer>Log in with the slip your school gave you, or make an account. It costs no data.</footer>
        </article>
      </div>
    </>
  );
}
