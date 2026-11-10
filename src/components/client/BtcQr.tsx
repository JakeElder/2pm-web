"use client";

import { toDataURL } from "qrcode";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import css from "../ui/GetInvolved/GetInvolved.module.css";

export const BtcQr = ({ address }: { address: string }) => {
  const { t } = useTranslation();
  const [src, setSrc] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setSrc(undefined);
    setFailed(false);
    void toDataURL(address, {
      errorCorrectionLevel: "M",
      margin: 4,
      width: 256,
    })
      .then((value) => {
        if (active) {
          setSrc(value);
        }
      })
      .catch(() => {
        if (active) {
          setFailed(true);
        }
      });
    return () => {
      active = false;
    };
  }, [address]);

  return (
    <div className={css["qr-wrapper"]}>
      <div className={css["qr-separator"]} />
      <div className={css["qr-frame"]} id="btc-qr">
        {src ? (
          <img
            className={css["qr-image"]}
            src={src}
            alt={t("get-involved.donate.qr.alt")}
            width={256}
            height={256}
          />
        ) : (
          <span role="status">
            {failed
              ? t("get-involved.donate.qr.unavailable")
              : t("get-involved.donate.qr.generating")}
          </span>
        )}
      </div>
    </div>
  );
};
