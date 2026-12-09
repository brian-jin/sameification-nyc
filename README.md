# Same-ification NYC

**Mapping the Same-ification of NYC, from Blank Street to 7th Street**

Are NYC neighborhoods truly losing their unique identities? It follows more than 30,000 restaurants across 386 neighborhoods, using NYC OpenData inspection records from March 2022 and September 2026 snapshots.

**Explore the interactive platform at: https://brian-jin.github.io/sameification-nyc/** You can look up any neighborhood to see how chain heavy it is, how it ranks against the rest of the city, compare it to other neighborhoods, and see which neighborhoods it is most similar to. The platform contains a mapping dashboard with metrics throughout 2019 to 2026. To learn more, read the Findings and Methodology page!

Built for my class: CS573 Data Visualization with React, TypeScript and D3.

## Story

Have you ever taken the subway from one neighborhood to another and noticed the same storefronts? This phenomenon is what people have started calling "same-ification," a term inspired by [The Infatuation](https://theinfatuation.substack.com/p/thoughts-on-the-same-ification-of): neighborhoods losing what sets them apart as the same exact businesses open everywhere.

I wanted to find out whether this feeling holds true to real data. The project maps every restaurant in the city's health inspection records onto a neighborhood and asks three things:

- How chain-heavy is each neighborhood, and how has that changed since 2022?
- Which neighborhoods look most alike?
- Which neighborhoods have changed the most?

## Idea

The idea started in Week 2 of the course as one of three final project options that I had, alongside climate and heat vulnerability in NYC and AI's impact on the skills that employers want. I was drawn to this project in particular, as a NYC native and a big foodie. I couldn't help but notice the rapid expansion of chains such as Luckin Coffee. Although, a huge chain in China, it only recently appeared in NYC just a couple of years ago and never before in the U.S. In just two or so years, it's now up more than 10 stores in NYC, comparable to Raising Cane's. Similarly, 7th Street Burger only had 2 locations when I graduated high school 4 years ago. Now, it has more than 10 times the amount of storefronts across the city!

The planning work, written in the course's own steps, is in [docs/final-project/FINAL_PROJECT](docs/final-project/FINAL_PROJECT/final_project.md):

![Rough sketch](docs/final-project/FINAL_PROJECT/images/rough_sketch.png)

The data comes from the [DOHMH restaurant inspection file](https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j/about_data) (NYC Open Data) and neighborhood boundaries from Zillow, republished by Chris Whong.

## Iterations and Prototypes

**Early exercises (Weeks 1 to 5)** built the skills on a smaller restaurant-grades dataset, before I committed to the final project.

| Week | What I made |
| --- | --- |
| 1 | A responsive scatter plot with D3 |
| 2 | A dataset summary of NYC restaurant grades, with a borough map |
| 3 | A first visual of violation counts |
| 4 | A second pass on that visual |
| 5 | A new interaction: sortable columns in a table beside the chart |

**The final project (Weeks 6 to 13)** grew from a single map into the full site.

| Week | What changed |
| --- | --- |
| [6](https://brian-jin.github.io/sameification-nyc/?example=6) | **First version.** Neighborhood map with restaurants drawn as points and filtered by chain tier. Writing this up showed me the data's limits: informal boundaries, approximate coordinates, and chains counted only within NYC. |
| [7](https://brian-jin.github.io/sameification-nyc/?example=7) | **Second version.** Added hexbin aggregation and zoom to a selected neighborhood, based on two Observable examples by Mike Bostock. This is also where the teal color palette was defined using an online generator, [Coolors](https://coolors.co/)  |
| [8](https://brian-jin.github.io/sameification-nyc/?example=8) | **Iteration.** Restaurant search, a ranking of neighborhoods, and comparing neighborhoods side by side. |
| [10](https://brian-jin.github.io/sameification-nyc/?example=9) | **New interactions.** Linked highlighting between lists and the map, and more ways to explore a neighborhood. |
| [11](https://brian-jin.github.io/sameification-nyc/?example=11) | **Next iteration.** Added a similarity score between neighborhoods and a panel that summarizes the selected one. New features inspired by tinkering on [VizHub](https://vizhub.com/) |
| [12](https://brian-jin.github.io/sameification-nyc/?example=12) | Brought the pieces together in an explorer, with a cuisine breakdown, a written story and methodology, and an updated design. |
| [13](https://brian-jin.github.io/sameification-nyc/?example=13) | Rebuilt as a full story: a landing page with a looping map animation, a Findings page, a Methodology page, and polished up views. |

Along the way, the biggest challenge was moving from my brain to a big pile of controls of what I wanted users to be able to accomplish to finally a guided story and an interactive way of exploration.

More detail on each step, including how the numbers are produced, is on the site's Methodology page.
