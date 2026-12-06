import {describe,it,expect} from "vitest";
import {isPropertyCategory, propertyCategory, hasApprovedPropertyFacts} from "@/lib/product-industries";
describe("legacy property classification",()=>{
 it("persists real estate when optional category is omitted",()=>{expect(propertyCategory("")).toBe("Real estate");expect(propertyCategory("Residential")).toBe("Residential");});
 it("never treats a generic marker or unknown category as a recognized property",()=>{expect(isPropertyCategory("industry:other")).toBe(false);expect(isPropertyCategory(null)).toBe(false);expect(isPropertyCategory("BPO")).toBe(false);});
 it("recognizes approved amenities and location without mandatory BHK fields",()=>{expect(hasApprovedPropertyFacts({location:"Mumbai",amenities:"Gym"})).toBe(true);expect(hasApprovedPropertyFacts({pricing:"null",location:"",amenities:"[]"})).toBe(false);expect(hasApprovedPropertyFacts({product_information:"Sales outsourcing"})).toBe(false);});
});
