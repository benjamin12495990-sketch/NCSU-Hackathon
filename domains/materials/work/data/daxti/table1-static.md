# A compilation of experimental data on the mechanical properties and microstructural features of Ti-alloys

## Table 1. Properties and additional fields included in the database.

| **Property/Variable** | **Format** | **Unit** | **Description** |
| --- | --- | --- | --- |
| id | Integer | - | Unique identifier of a material. |
| eid | String | - | A conventional material identification based on the composition. |
| formula | String | - | Pymatgen compatible formula (at.%). |
| R1 | Integer | - | Unique identifier of a reference. |
| R2 | String | - | DOI of a reference. |
| R3 | String | - | Citation schema (e.g., surname2021). |
| F1 | Binary | - | =1, the study reports the oxygen content. |
| F2 | Binary | - | =1, the microstructural analysis employed a high-resolution technique. |
| F3 | Binary | - | =1, the material shows a non-linear elastic behavior. |
| P0 | Float | wppm | Measured oxygen content in weight parts per million (wppm). |
| P1 | Float | μm | Estimated average grain size. |
| YM | Float | GPa | Experimental Young modulus. |
| YM\_err | Float | GPa | The error associated with the Young modulus. |
| YS | Float | MPa | Experimental yield strength. |
| YS\_err | Float | MPa | Error associated with the yield strength. |
| UTS | Float | MPa | Ultimate tensile strength or maximum compression strength (in compression tests). |
| UTS\_err | Float | MPa | The error associated with the ultimate tensile strength. |
| DAR | Float | % | Deformation at the rupture point or maximum reported strain (negative values for compression tests). |
| DAR\_err | Float | DAR\_err | The error associated with the deformation at rupture. |
| HV | Float | HV | Experimental Vickers hardness. |
| HV\_err | Float | HV | The error associated with the hardness. |
| moe | Float | % | A classical parameter known as &quot;molybdenum equivalent&quot; that represents β-phase stability. |
| moe\_class | String | - | A classification based on the β-phase stability. Possible values are: &quot;rich&quot;, &quot;near&quot;, &quot;meta&quot;, &quot;stable&quot; or &quot;other&quot;. |
| P1 | String | - | Identification of the predominant phase (matrix). |
| P2 | String | - | Identification of the secondary phase. |
| P3 | String | - | Identification of the tertiary phase. |
| condition | String | - | Processing conditions to which the material was subjected: ST-WQ (solution treated and water quenched), ST-AC (ST and air-cooled), ST-FC (ST and furnace cooled), PM (powder-metallurgy), As-cast. |
| comments | String | - | Relevant information not included in other variables. |
| composition | String | - | Similar to the &quot;formula&quot; field, but enables a direct integration with the pymatgen.Composition module. |