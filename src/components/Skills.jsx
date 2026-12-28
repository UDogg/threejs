import React from "react";

import { skills } from "../constants";
import { SectionWrapper } from "../hoc";

const Skills = () => (
  <div className='grid md:grid-cols-2 gap-6'>
    {skills.map((group) => (
      <div key={group.name} className='bg-tertiary rounded-2xl p-6'>
        <h3 className='text-white text-[18px] font-bold'>{group.name}</h3>
        <ul className='mt-4 flex flex-wrap gap-2'>
          {group.items.map((item) => (
            <li key={item} className='bg-primary text-white-100 text-[13px] rounded-lg px-3 py-1'>
              {item}
            </li>
          ))}
        </ul>
      </div>
    ))}
  </div>
);

export default SectionWrapper(Skills, "skills");
