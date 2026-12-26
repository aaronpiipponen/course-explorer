/** The shared discovery basis switch and the wording key of each choice. */
import { OptionSwitch } from "../../shared/OptionSwitch";
import { useWording } from "../../shared/useWording";
import type { UiTextKey } from "../../shared/wording";
import { DISCOVERY_BASES, type DiscoveryBasis } from "./state";

/** Return the wording key of one discovery basis choice. */
export function discoveryBasisLabel(basis: DiscoveryBasis): UiTextKey {
  return basis === "completed"
    ? "Completed (basis)"
    : basis === "selected"
      ? "Selected (basis)"
      : "Custom (basis)";
}

/** Render the discovery basis choice as one OptionSwitch over DISCOVERY_BASES. */
export function DiscoverBasisSwitch({
  basis,
  onChange,
}: {
  basis: DiscoveryBasis;
  onChange: (basis: DiscoveryBasis) => void;
}) {
  const { t } = useWording();
  return (
    <OptionSwitch
      labels={DISCOVERY_BASES.map((value) => t(discoveryBasisLabel(value)))}
      selectedIndex={DISCOVERY_BASES.indexOf(basis)}
      onChange={(index) => onChange(DISCOVERY_BASES[index])}
      ariaLabel={t("Discovery basis")}
    />
  );
}
