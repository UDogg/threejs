import React from "react";
import { motion } from "framer-motion";

import { styles } from "../styles";
import { education } from "../constants";
import { SectionWrapper } from "../hoc";
import { textVariant } from "../utils/motion";

const Education = () => (
  <>
    <motion.div variants={textVariant()}>
      <p className={styles.sectionSubText}>Where I studied</p>
      <h2 className={styles.sectionHeadText}>Education.</h2>
    </motion.div>

    <div className='mt-10 flex flex-col gap-6 max-w-3xl mx-auto'>
      {education.map((item, index) => (
        <div key={index} className='bg-tertiary rounded-2xl p-6'>
          <div className='flex flex-wrap justify-between gap-x-6'>
            <h3 className='text-white text-[20px] font-bold'>{item.school}</h3>
            <p className='text-secondary text-[16px]'>{item.date}</p>
          </div>
          <div className='flex flex-wrap justify-between gap-x-6 text-secondary text-[16px]'>
            <p>{item.degree}</p>
            <p>{item.location}</p>
          </div>
          {item.note && <p className='mt-3 whitespace-pre-line text-white-100 text-[14px]'>{item.note}</p>}
        </div>
      ))}
    </div>
  </>
);

export default SectionWrapper(Education, "education");
