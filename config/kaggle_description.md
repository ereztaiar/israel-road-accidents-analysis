## About

Every road accident with casualties recorded by the police in Israel in {years}: {accidents} accidents, one row each, {column_count} columns.
The yearly public use files of the Israel Central Bureau of Statistics (CBS) were joined into one table, and the columns and values were translated to English.

{fatal} accidents were fatal, {severe} severe and {light} light.

## Files

- **accidents.csv**: one row per accident. Coded columns have the original code and an English `_label` column.
- **codebook.csv**: every code, in English and in the original Hebrew, with the number of accidents.
- **columns.csv**: what each column means, and its original CBS name.

## Read before using

- **A row is an accident, not a person.** The number of people hurt or killed is not in the source files. `severity` is the worst injury in the accident.
- **Only accidents reported to the police and investigated are included.** According to the CBS, changes in when the police open a case affect comparisons between years. 2020 was also a COVID-19 year.
- **These are counts, not risk.** They are not adjusted for population or traffic.
- **Location:** {exact} of the accidents have an exact location (`location_accuracy` = 1). The others sit on the middle of a street, road section or locality, so leave them out of heat maps. {no_location} have no location.
- **Wrong locations:** {misplaced} more accidents have coordinates that don't match their locality, so filter them out before mapping. See the list below.
- **Road numbers exist only outside localities.** -1 means there is no value.
- `locality_type` keeps the official CBS grouping of localities by size, type and population group.

## Accidents with a wrong location

In the CBS files, {misplaced} accidents have coordinates far from their own locality. For example, some accidents in Eilat (spelled Elat in the data) are placed near Yehud, about 275 km away. The coordinates look wrong and not the locality. They were left as they are in the source, so `x`, `y`, `latitude`, `longitude`, `police_region` and `police_district` can't be trusted for these rows. The correct coordinates are not in the files.

To find them, match both `locality_code` and `urban_junction`:

{misplaced_table}

## What was changed

The five files were joined, columns were renamed, and columns that were almost empty, constant or very detailed (such as street and house number) were removed.
Added: the hour, latitude and longitude (converted from the Israeli grid), the police region at the location (boundaries from before a region was split off in 2026), and locality names.
English labels were translated by hand from the CBS dictionary and are not official.

## Source and license

The Central Bureau of Statistics (CBS), road accidents with casualties, public use files {years} (accessed 28.12.2026), available online: {source}, distributed according to the CBS license at {license}.
The license allows copying, sharing, adapting and commercial use, with credit to the source. It forbids trying to identify people, and suggesting that the CBS endorses you.

Locality names: Population and Immigration Authority. Police boundaries: Israel Police. Both from data.gov.il.

The code, and an interactive map in Hebrew: https://github.com/ereztaiar/israel-road-accidents-analysis

Interactive map: https://ereztaiar.github.io/israel-road-accidents-analysis/
