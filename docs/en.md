# AquaCell

Culligan AquaCell water softeners: salt level, remaining autonomy and alerts.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **AquaCell** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and fill in:

- **Email** and **Password**: those of your AquaCell app (the softener must have its i-Lid and be set up in the app). The password is stored by Gladys and never logged.
- **Brand**: AquaCell (default) or Harvey, depending on the app you use.
- **Refresh interval**: how often the cloud is read (15 minutes by default; the softeners report a few times a day).
- **Low salt threshold**: the remaining autonomy, in days, under which the _Salt running low_ trigger fires (14 by default).

Save, then click **Test the connection**: the integration tells how many softeners it found.

## Usage

Open **Discovery** and scan: every softener of the account is offered. Each device has the salt level and autonomy of the left and right tanks, the remaining autonomy, the WiFi quality (high = 100, medium = 60, low = 30) and the battery of the i-Lid. All devices are read with one cloud request at the chosen interval. This integration uses the AquaCell cloud only (internet required) and works for any country where the AquaCell app works.

## Scenes and dashboards

**Triggers**: _Salt running low_ (autonomy under the threshold), _i-Lid removed_ and _Softener offline_ (no report for 48 hours). Each fires once per change, with the softener name, remaining autonomy and salt levels as variables, and can be filtered by softener.

**Action**: _Refresh the softeners_ reads the cloud now and returns the number of softeners and the lowest autonomy.

**Widget**: _Salt status_ shows two live gauges and a colored row per softener (green, orange under twice the threshold, red under the threshold), with a refresh button.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-aquacell/issues).
