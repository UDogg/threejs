import React from "react";
import { motion } from "framer-motion";

import { styles } from "../styles";
import { funFacts } from "../constants";
import { SectionWrapper } from "../hoc";
import { textVariant } from "../utils/motion";

const FunFacts = () => (
  <>
    <motion.div variants={textVariant()}>
      <p className={styles.sectionSubText}>Away from the keyboard</p>
      <h2 className={styles.sectionHeadText}>Fun Facts.</h2>
    </motion.div>

    <div className='mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-6'>
      {funFacts.map((fact, index) => (
        <div key={index} className='bg-tertiary rounded-2xl p-6 text-center'>
          <span className='text-[36px]' aria-hidden='true'>{fact.icon}</span>
          <p className='mt-3 text-white-100 text-[15px]'>{fact.text}</p>
        </div>
      ))}
    </div>
  </>
);

export default SectionWrapper(FunFacts, "fun-facts");
